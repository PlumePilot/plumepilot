import { exact, identifier } from "./contracts.mjs";

const supportedTypes = new Set(["material-pdf", "export-image"]);
const domainLabel = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const unsafePath = /(?:^|\/)\.{1,2}(?=\/|$)|%(?:2e|2f|5c|25|3f|23|[01][0-9a-f]|7f)/i;
const unsafeReference = /[^\x21-\x7e]|[\\#]|%(?![0-9a-f]{2})/i;

function dnsName(value) {
  if (typeof value !== "string" || value.length > 253) return false;
  const labels = value.split(".");
  return labels.length >= 2 && labels.every(label => domainLabel.test(label)) &&
    /^[a-z]/.test(labels.at(-1)) && !/(?:^|\.)(?:localhost|local|internal|home\.arpa)$/.test(value);
}

function acceptableReference(value) {
  return typeof value === "string" && value.length > 0 && value.length <= 8192 &&
    !unsafeReference.test(value) && !unsafePath.test(value.split("?", 1)[0]);
}

function parseDestination(input) {
  if (!acceptableReference(input)) return null;
  const authority = /^https:\/\/([^/?]+)(?=\/|\?|$)/i.exec(input)?.[1]?.toLowerCase();
  if (!authority) return null;
  const value = URL.parse(input);
  if (!value || !dnsName(value.hostname) ||
      (authority !== value.hostname && authority !== value.hostname + ":443") || value.pathname.includes("//")) return null;
  return value;
}

// Compatibility containment for the resource types already selected by the
// runtime. This is URL syntax and type checking, not a provider catalogue.
export function legacyBuilderDestination(type, input) {
  const value = parseDestination(input);
  if (!value) return null;
  const cdn = /^[a-z0-9]+\.cloudfront\.net$/.test(value.hostname);
  if (type === "material-pdf" && cdn && /\.pdf$/i.test(value.pathname)) return value.href;
  if (type === "export-image" && (cdn || value.hostname === "ita01.s3.eu-west-1.amazonaws.com") &&
      /\.(?:jpe?g|png)$/i.test(value.pathname)) return value.href;
  return null;
}

// Only trusted configuration supplies rules. An empty catalogue authorizes no
// destinations. Allowing a destination has no effect on operation authority.
export function createResourceDestinations(rules = []) {
  if (!Array.isArray(rules)) throw new TypeError("Invalid resource destination rules");
  const catalogue = Array.from(rules, rule => {
    if (!exact(rule, ["platform", "type", "host", "path", "initial", "redirectFrom"]) ||
        !identifier(rule.platform) || !supportedTypes.has(rule.type) || !dnsName(rule.host) ||
        !acceptableReference(rule.path) || !rule.path.startsWith("/") || /[?%]/.test(rule.path) ||
        rule.path.includes("//") || typeof rule.initial !== "boolean" ||
        !Array.isArray(rule.redirectFrom) || !Array.from(rule.redirectFrom).every(dnsName)) {
      throw new TypeError("Invalid resource destination rule");
    }
    return { ...rule, redirectFrom: [...rule.redirectFrom] };
  });

  function matches(rule, platform, type, value) {
    return platform === rule.platform && type === rule.type &&
      value.hostname === rule.host && (value.pathname === rule.path ||
        (rule.path.endsWith("/") && value.pathname.startsWith(rule.path)));
  }

  function permitted(platform, type, value, previousHost) {
    return catalogue.some(rule => matches(rule, platform, type, value) &&
      (previousHost === undefined ? rule.initial : rule.redirectFrom.includes(previousHost)));
  }

  return Object.freeze({
    initial(platform, type, input) {
      const value = parseDestination(input);
      return value && permitted(platform, type, value) ? value.href : null;
    },
    redirect(platform, type, previous, location) {
      const from = parseDestination(previous);
      if (!from || !acceptableReference(location) || location.startsWith("//") ||
          !catalogue.some(rule => matches(rule, platform, type, from) && (rule.initial || rule.redirectFrom.length))) return null;
      const absolute = /^[a-z][a-z0-9+.-]*:/i.test(location);
      const value = parseDestination(absolute ? location : new URL(location, from).href);
      return value && permitted(platform, type, value, from.hostname) ? value.href : null;
    },
  });
}
