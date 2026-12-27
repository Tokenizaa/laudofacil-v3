var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};

// src/server/supabaseAdmin.ts
import { createClient } from "@supabase/supabase-js";
function env(key) {
  const value = process.env[key];
  return typeof value === "string" ? value.trim() : "";
}
function getSupabaseServerUrl() {
  return env("SUPABASE_URL");
}
function getSupabaseAnonServerKey() {
  return env("SUPABASE_ANON_KEY") || env("SUPABASE_PUBLISHABLE_KEY");
}
function getSupabaseServiceRoleKey() {
  return env("SUPABASE_SERVICE_ROLE_KEY");
}
function getSupabasePublicRuntimeConfig() {
  const url = getSupabaseServerUrl();
  const anonKey = getSupabaseAnonServerKey();
  if (!url || !anonKey || !(url.startsWith("https://") || url.startsWith("http://"))) return null;
  return { url, anonKey };
}
function isSupabaseServerConfigured() {
  const url = getSupabaseServerUrl();
  const key = getSupabaseAnonServerKey() || getSupabaseServiceRoleKey();
  return Boolean(url && key && /^https?:\/\//i.test(url));
}
function isSupabaseAdminConfigured() {
  const url = getSupabaseServerUrl();
  const key = getSupabaseServiceRoleKey();
  return Boolean(url && key && /^https?:\/\//i.test(url));
}
function getSupabasePublicConfigSummary() {
  const url = getSupabaseServerUrl();
  let host;
  try {
    if (url) host = new URL(url).host;
  } catch {
    host = void 0;
  }
  return {
    configured: isSupabaseServerConfigured(),
    adminConfigured: isSupabaseAdminConfigured(),
    ...host ? { host } : {}
  };
}
function getSupabaseAdminClient() {
  const url = getSupabaseServerUrl();
  const serviceKey = getSupabaseServiceRoleKey();
  if (!url || !serviceKey) {
    throw new Error(
      "SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY n\xE3o configurada no ambiente do servidor."
    );
  }
  const signature = `${url}|${serviceKey.slice(0, 8)}:${serviceKey.length}`;
  if (!cachedAdminClient || cachedAdminSignature !== signature) {
    cachedAdminClient = createClient(url, serviceKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false
      }
    });
    cachedAdminSignature = signature;
  }
  return cachedAdminClient;
}
function createSupabaseUserClient(accessToken) {
  const url = getSupabaseServerUrl();
  const anonKey = getSupabaseAnonServerKey();
  if (!url || !anonKey) {
    throw new Error(
      "SUPABASE_URL ou SUPABASE_ANON_KEY n\xE3o configurada no ambiente do servidor."
    );
  }
  return createClient(url, anonKey, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false
    }
  });
}
async function verifySupabaseAccessToken(token) {
  const url = getSupabaseServerUrl();
  const apiKey = getSupabaseAnonServerKey() || getSupabaseServiceRoleKey();
  if (!url || !apiKey) {
    throw new Error("SUPABASE_URL n\xE3o configurada no ambiente do servidor.");
  }
  const client = createClient(url, apiKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false
    }
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) {
    throw new Error(error?.message || "Token de sess\xE3o Supabase inv\xE1lido ou expirado.");
  }
  const user = data.user;
  const meta = user.user_metadata ?? {};
  const displayName = typeof meta.display_name === "string" && meta.display_name.trim() || typeof meta.full_name === "string" && meta.full_name.trim() || void 0;
  return {
    uid: user.id,
    email: user.email,
    emailVerified: Boolean(user.email_confirmed_at || user.confirmed_at),
    displayName
  };
}
async function fetchActiveMemberRole(params) {
  const { orgId, uid, accessToken } = params;
  if (!isSupabaseServerConfigured()) {
    return {
      exists: false,
      active: false,
      error: "SUPABASE_URL/SUPABASE_ANON_KEY n\xE3o configurada no servidor."
    };
  }
  try {
    const client = isSupabaseAdminConfigured() ? getSupabaseAdminClient() : createSupabaseUserClient(accessToken);
    const [memberRes, profileRes] = await Promise.all([
      client.from("organization_members").select("role, status").eq("organization_id", orgId).eq("user_id", uid).maybeSingle(),
      client.from("user_profiles").select("status, is_superadmin").eq("id", uid).maybeSingle()
    ]);
    if (memberRes.error) {
      return { exists: false, active: false, error: memberRes.error.message };
    }
    if (!memberRes.data) {
      return { exists: false, active: false };
    }
    const profileSuspended = profileRes.data?.status === "suspenso";
    const memberActive = memberRes.data.status === "ativo" && !profileSuspended;
    return {
      exists: true,
      active: memberActive,
      role: typeof memberRes.data.role === "string" ? memberRes.data.role : void 0,
      isSuperadmin: Boolean(profileRes.data?.is_superadmin)
    };
  } catch (err) {
    return {
      exists: false,
      active: false,
      error: err instanceof Error ? err.message : "Erro ao validar associa\xE7\xE3o \xE0 organiza\xE7\xE3o."
    };
  }
}
var cachedAdminClient, cachedAdminSignature;
var init_supabaseAdmin = __esm({
  "src/server/supabaseAdmin.ts"() {
    cachedAdminClient = null;
    cachedAdminSignature = "";
  }
});

// src/engine/marketResearchEngine.ts
function normalizeText(value) {
  return (value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/\s+/g, " ");
}
function classifyPropertyFamily(category, propertyType) {
  if (category === "rural") return "rural";
  const t = normalizeText(propertyType);
  if (/(fazenda|sitio|chacara|gleba rural|haras|pastagem|lavoura|rural)/.test(t)) return "rural";
  if (/(terreno|lote|gleba|area urbana)/.test(t)) return "terreno";
  if (/(galpao|industrial|armazem|fabrica|deposito)/.test(t)) return "industrial";
  if (/(sala|loja|comercial|escritorio|conjunto|ponto|predio comercial|hotel|pousada)/.test(t)) return "comercial";
  if (/(apartamento|apto|casa|residencial|sobrado|cobertura|kitnet|studio|flat|duplex|triplex|condominio)/.test(t)) {
    return "residencial";
  }
  return "outro";
}
function isCompatiblePropertyCategory(subjectCategory, subjectType, candidateCategory, candidateType) {
  const sFam = classifyPropertyFamily(subjectCategory, subjectType);
  const cFam = classifyPropertyFamily(candidateCategory ?? subjectCategory, candidateType);
  if (sFam === "rural" && cFam !== "rural") {
    return { compatible: false, reason: `Incompat\xEDvel: avaliando rural e candidato "${candidateType || "urbano"}".` };
  }
  if (sFam !== "rural" && cFam === "rural") {
    return { compatible: false, reason: "Incompat\xEDvel: avaliando urbano e candidato rural." };
  }
  if (sFam !== "outro" && cFam !== "outro" && sFam !== cFam) {
    return {
      compatible: false,
      reason: `Incompat\xEDvel: fam\xEDlia ${sFam} (${subjectType}) n\xE3o deve ser misturada com ${cFam} (${candidateType || "n\xE3o informado"}).`
    };
  }
  return { compatible: true };
}
function buildSearchCriteriaFromProperty(property, overrides) {
  const missingAttributes = [];
  const targetArea = property?.privateArea || property?.usefulArea || property?.builtArea || property?.landArea;
  if (!property?.city) missingAttributes.push("Munic\xEDpio");
  if (!property?.state) missingAttributes.push("UF");
  if (!property?.neighborhood) missingAttributes.push("Bairro");
  if (typeof property?.latitude !== "number" || typeof property?.longitude !== "number") {
    missingAttributes.push("Coordenadas geogr\xE1ficas");
  }
  if (!targetArea || targetArea <= 0) missingAttributes.push("\xC1rea de refer\xEAncia");
  const computedMinArea = typeof targetArea === "number" && targetArea > 0 ? Math.max(10, Math.round(targetArea * 0.75)) : void 0;
  const computedMaxArea = typeof targetArea === "number" && targetArea > 0 ? Math.round(targetArea * 1.25) : void 0;
  const base = {
    propertyCategory: property?.category ?? "urbano",
    propertyType: property?.propertyType || "Apartamento",
    city: property?.city || "",
    state: (property?.state || "").toUpperCase(),
    neighborhood: property?.neighborhood || void 0,
    latitude: property?.latitude,
    longitude: property?.longitude,
    radiusKm: property?.category === "rural" ? 25 : 2,
    targetArea: targetArea && targetArea > 0 ? targetArea : void 0,
    minArea: computedMinArea,
    maxArea: computedMaxArea,
    bedrooms: property?.bedrooms,
    bathrooms: property?.bathrooms,
    parkingSpaces: property?.parkingSpaces,
    constructiveStandard: property?.constructiveStandard,
    maxAgeMonths: 12,
    minSamples: 6,
    transactionFilter: "todos",
    allowControlledRelaxation: true
  };
  return {
    criteria: {
      ...base,
      ...overrides,
      state: (overrides?.state ?? base.state).toUpperCase(),
      radiusKm: Math.max(0.5, Math.min(200, Number(overrides?.radiusKm ?? base.radiusKm) || base.radiusKm)),
      minSamples: Math.max(3, Math.min(50, Math.round(Number(overrides?.minSamples ?? base.minSamples) || 6)))
    },
    missingAttributes
  };
}
function haversineDistanceKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => deg * Math.PI / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}
function canonicalizeUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return void 0;
  const trimmed = rawUrl.trim();
  if (!trimmed) return void 0;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return void 0;
    }
    for (const key of Array.from(parsed.searchParams.keys())) {
      if (TRACKING_PARAMS.has(key.toLowerCase())) {
        parsed.searchParams.delete(key);
      }
    }
    parsed.hash = "";
    const pathname = parsed.pathname.replace(/\/+$/, "") || "/";
    const sorted = new URLSearchParams(
      Array.from(parsed.searchParams.entries()).sort(([a], [b]) => a.localeCompare(b))
    );
    const qs = sorted.toString();
    return `${parsed.protocol}//${parsed.host.toLowerCase()}${pathname}${qs ? `?${qs}` : ""}`;
  } catch {
    return void 0;
  }
}
function computeSafeId(seed) {
  let h1 = 2166136261;
  let h2 = 2654435769;
  for (let i = 0; i < seed.length; i++) {
    const c = seed.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 16777619);
    h2 ^= c + i;
    h2 = Math.imul(h2, 2246822507);
  }
  return `mc_${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(6, "0")}`;
}
function normalizeAndScoreCandidate(raw, criteria, searchId, collectedAtIso) {
  const issues = [];
  const canonicalUrl = canonicalizeUrl(raw.listingUrl);
  const safeUrl = canonicalUrl;
  const totalPrice = typeof raw.totalPrice === "number" && Number.isFinite(raw.totalPrice) && raw.totalPrice > 0 ? raw.totalPrice : void 0;
  const area = typeof raw.area === "number" && Number.isFinite(raw.area) && raw.area > 0 ? raw.area : void 0;
  const dataNature = raw.dataNature ?? (raw.transactionType === "transacao" ? "transacao" : raw.transactionType === "referencia" ? "outra_referencia" : "anuncio");
  const isIndividualComparable = dataNature === "anuncio" || dataNature === "transacao";
  if (isIndividualComparable) {
    if (!totalPrice) issues.push("Pre\xE7o ausente ou inv\xE1lido (\u2264 0)");
    if (!area) issues.push("\xC1rea ausente ou inv\xE1lida (\u2264 0)");
  }
  if (raw.listingUrl && !canonicalUrl) issues.push("URL original rejeitada por esquema inv\xE1lido");
  if (!raw.listingUrl && dataNature === "anuncio") issues.push("An\xFAncio sem link de origem verific\xE1vel");
  const unitPrice = totalPrice && area ? Number((totalPrice / area).toFixed(2)) : void 0;
  if (unitPrice !== void 0) {
    if (criteria.propertyCategory === "urbano" && (unitPrice < 200 || unitPrice > 25e4)) {
      issues.push(`Valor unit\xE1rio at\xEDpico (R$ ${unitPrice.toFixed(2)}/m\xB2) \u2014 verificar unidade/\xE1rea`);
    }
  }
  let distanceKm;
  if (typeof criteria.latitude === "number" && typeof criteria.longitude === "number" && typeof raw.latitude === "number" && typeof raw.longitude === "number") {
    distanceKm = haversineDistanceKm(criteria.latitude, criteria.longitude, raw.latitude, raw.longitude);
  }
  const compat = isIndividualComparable ? isCompatiblePropertyCategory(
    criteria.propertyCategory,
    criteria.propertyType,
    raw.propertyCategory,
    raw.propertyType
  ) : { compatible: true };
  if (!compat.compatible) {
    issues.push(compat.reason || "Categoria incompat\xEDvel");
  }
  let score = 0;
  if (!isIndividualComparable) {
    score = dataNature === "estatistica_agregada" ? 40 : 30;
  } else {
    if (compat.compatible) score += 30;
    if (criteria.targetArea && area) {
      const ratioDiff = Math.abs(area - criteria.targetArea) / criteria.targetArea;
      if (ratioDiff <= 0.15) score += 25;
      else if (ratioDiff <= 0.3) score += 18;
      else if (ratioDiff <= 0.5) score += 10;
      else score += 3;
    } else if (area) {
      score += 10;
    }
    if (distanceKm !== void 0) {
      if (distanceKm <= 0.8) score += 25;
      else if (distanceKm <= criteria.radiusKm) score += 18;
      else if (distanceKm <= criteria.radiusKm * 2) score += 8;
    } else if (criteria.neighborhood && raw.neighborhood && normalizeText(criteria.neighborhood) === normalizeText(raw.neighborhood)) {
      score += 20;
    } else if (criteria.city && raw.city && normalizeText(criteria.city) === normalizeText(raw.city)) {
      score += 10;
    }
    if (criteria.bedrooms && raw.bedrooms) {
      if (raw.bedrooms === criteria.bedrooms) score += 10;
      else if (Math.abs(raw.bedrooms - criteria.bedrooms) === 1) score += 5;
    }
    if (criteria.parkingSpaces && raw.parkingSpaces) {
      if (raw.parkingSpaces === criteria.parkingSpaces) score += 5;
      else if (Math.abs(raw.parkingSpaces - criteria.parkingSpaces) === 1) score += 2;
    }
    if (raw.publishedAt) {
      const pubMs = Date.parse(raw.publishedAt);
      if (Number.isFinite(pubMs)) {
        const ageMonths = (Date.now() - pubMs) / (30.4375 * 864e5);
        if (ageMonths <= 6) score += 5;
        else if (ageMonths <= 12) score += 3;
      }
    }
  }
  score = Math.max(0, Math.min(100, score));
  const isIncompatible = isIndividualComparable && !compat.compatible;
  const isIncomplete = !isIndividualComparable || !totalPrice || !area;
  const reviewStatus = isIncompatible ? "descartado" : isIncomplete ? "incompleto" : "pendente";
  const idSeed = `${searchId}|${raw.providerId}|${dataNature}|${raw.externalId || ""}|${canonicalUrl || ""}|${raw.address || ""}|${area || 0}|${totalPrice || 0}`;
  return {
    id: computeSafeId(idSeed),
    searchId,
    providerId: raw.providerId,
    sourceName: raw.sourceName,
    externalId: raw.externalId,
    canonicalUrl,
    listingUrl: safeUrl,
    title: raw.title,
    description: raw.description,
    propertyCategory: raw.propertyCategory ?? criteria.propertyCategory,
    propertyType: raw.propertyType,
    transactionType: raw.transactionType,
    dataNature,
    usageTerms: raw.usageTerms,
    confidenceLevel: raw.confidenceLevel ?? (isIndividualComparable ? totalPrice && area ? "media" : "baixa" : "informativa"),
    limitations: raw.limitations,
    totalPrice,
    area,
    unitPrice,
    address: raw.address,
    neighborhood: raw.neighborhood,
    city: raw.city,
    state: raw.state,
    latitude: raw.latitude,
    longitude: raw.longitude,
    distanceKm,
    bedrooms: raw.bedrooms,
    bathrooms: raw.bathrooms,
    parkingSpaces: raw.parkingSpaces,
    ageYears: raw.ageYears,
    standard: raw.standard,
    conservation: raw.conservation,
    publishedAt: raw.publishedAt,
    collectedAt: collectedAtIso,
    images: raw.images,
    comparabilityScore: score,
    validationIssues: issues,
    reviewStatus,
    exclusionReason: isIncompatible ? compat.reason : void 0,
    isDemo: raw.isDemo
  };
}
function deduplicateCandidates(candidates) {
  const seenExternal = /* @__PURE__ */ new Map();
  const seenUrl = /* @__PURE__ */ new Map();
  const seenComposite = [];
  const result = [];
  for (const cand of candidates) {
    let dupOfGroup;
    let dupReason;
    if (cand.externalId) {
      const extKey = `${cand.providerId}:${normalizeText(cand.externalId)}`;
      const existing = seenExternal.get(extKey);
      if (existing) {
        dupOfGroup = existing;
        dupReason = `Duplicata por identificador externo (${cand.externalId}).`;
      } else {
        seenExternal.set(extKey, cand.id);
      }
    }
    if (!dupOfGroup && cand.canonicalUrl) {
      const existing = seenUrl.get(cand.canonicalUrl);
      if (existing) {
        dupOfGroup = existing;
        dupReason = "Duplicata por URL can\xF4nica id\xEAntica.";
      } else {
        seenUrl.set(cand.canonicalUrl, cand.id);
      }
    }
    if (!dupOfGroup && cand.area && cand.totalPrice) {
      const candArea = cand.area;
      const candPrice = cand.totalPrice;
      const match = seenComposite.find(({ c }) => {
        if (!c.area || !c.totalPrice) return false;
        const sameCity = normalizeText(c.city) === normalizeText(cand.city);
        const sameNeigh = Boolean(c.neighborhood && cand.neighborhood) && normalizeText(c.neighborhood) === normalizeText(cand.neighborhood);
        const sameAddress = Boolean(c.address && cand.address) && normalizeText(c.address) === normalizeText(cand.address);
        const sameType = normalizeText(c.propertyType) === normalizeText(cand.propertyType);
        const sameBeds = c.bedrooms === void 0 || cand.bedrooms === void 0 || c.bedrooms === cand.bedrooms;
        const areaDiff = Math.abs(c.area - candArea) / Math.max(c.area, candArea);
        const priceDiff = Math.abs(c.totalPrice - candPrice) / Math.max(c.totalPrice, candPrice);
        return sameCity && (sameNeigh || sameAddress) && sameType && sameBeds && areaDiff <= 0.03 && priceDiff <= 0.02;
      });
      if (match) {
        dupOfGroup = match.groupId;
        dupReason = "Duplicata prov\xE1vel por atributos compostos (endere\xE7o/bairro, tipo, \xE1rea \xB13% e pre\xE7o \xB12%).";
      } else {
        seenComposite.push({ groupId: cand.id, c: cand });
      }
    }
    if (dupOfGroup) {
      result.push({
        ...cand,
        duplicateGroupId: dupOfGroup,
        isDuplicate: true,
        reviewStatus: cand.reviewStatus === "descartado" ? "descartado" : "duplicado",
        exclusionReason: cand.exclusionReason || dupReason,
        validationIssues: [...cand.validationIssues ?? [], dupReason || "Poss\xEDvel duplicata"]
      });
    } else {
      result.push({
        ...cand,
        duplicateGroupId: cand.id,
        isDuplicate: false
      });
    }
  }
  return result;
}
function buildRelaxationSteps(base) {
  if (!base.allowControlledRelaxation) return [];
  const steps = [];
  const nextRadius1 = base.propertyCategory === "rural" ? Math.max(base.radiusKm, 50) : Math.max(base.radiusKm, 5);
  if (nextRadius1 > base.radiusKm) {
    steps.push({
      criteria: { ...base, radiusKm: nextRadius1 },
      adjustmentLabel: `Raio ampliado de ${base.radiusKm} km para ${nextRadius1} km (mantendo categoria e tipologia compat\xEDveis).`
    });
  }
  const target = base.targetArea;
  const nextRadius2 = base.propertyCategory === "rural" ? Math.max(nextRadius1, 80) : Math.max(nextRadius1, 10);
  if (target && target > 0) {
    steps.push({
      criteria: {
        ...base,
        radiusKm: nextRadius2,
        minArea: Math.max(10, Math.round(target * 0.6)),
        maxArea: Math.round(target * 1.4),
        maxAgeMonths: Math.max(base.maxAgeMonths ?? 12, 24)
      },
      adjustmentLabel: `Raio ampliado para ${nextRadius2} km, faixa de \xE1rea flexibilizada para \xB140% e janela temporal para 24 meses.`
    });
  }
  return steps;
}
function summarizeCandidatesCounts(candidates) {
  let valid = 0;
  let duplicated = 0;
  let incomplete = 0;
  let incompatible = 0;
  let discarded = 0;
  let incorporated = 0;
  for (const c of candidates) {
    if (c.reviewStatus === "incorporado") incorporated++;
    else if (c.reviewStatus === "duplicado") duplicated++;
    else if (c.reviewStatus === "incompleto") incomplete++;
    else if (c.reviewStatus === "descartado") {
      discarded++;
      if (c.validationIssues?.some((i) => i.startsWith("Incompat\xEDvel:"))) {
        incompatible++;
      }
    } else if (c.reviewStatus === "pendente") valid++;
  }
  return {
    found: candidates.length,
    valid,
    duplicated,
    incomplete,
    incompatible,
    discarded,
    incorporated
  };
}
var TRACKING_PARAMS;
var init_marketResearchEngine = __esm({
  "src/engine/marketResearchEngine.ts"() {
    TRACKING_PARAMS = /* @__PURE__ */ new Set([
      "utm_source",
      "utm_medium",
      "utm_campaign",
      "utm_term",
      "utm_content",
      "fbclid",
      "gclid",
      "ref",
      "source"
    ]);
  }
});

// src/engine/valuationEngine.ts
function computeInputHash(payload) {
  const str = JSON.stringify(payload);
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `BT-${(hash >>> 0).toString(16).toUpperCase().padStart(8, "0")}`;
}
function invertMatrix(matrix) {
  const n = matrix.length;
  const aug = matrix.map((row, i) => [
    ...row,
    ...Array.from({ length: n }, (_, j) => i === j ? 1 : 0)
  ]);
  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(aug[r][col]) > Math.abs(aug[pivotRow][col])) {
        pivotRow = r;
      }
    }
    if (Math.abs(aug[pivotRow][col]) < 1e-10) {
      return null;
    }
    [aug[col], aug[pivotRow]] = [aug[pivotRow], aug[col]];
    const pivot = aug[col][col];
    for (let j = 0; j < 2 * n; j++) {
      aug[col][j] /= pivot;
    }
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = aug[r][col];
      for (let j = 0; j < 2 * n; j++) {
        aug[r][j] -= factor * aug[col][j];
      }
    }
  }
  return aug.map((row) => row.slice(n));
}
function multiplyMatrixVector(M, v) {
  return M.map((row) => row.reduce((sum, val, idx) => sum + val * v[idx], 0));
}
function transpose(M) {
  return M[0].map((_, col) => M.map((row) => row[col]));
}
function multiplyMatrices(A, B) {
  const rows = A.length;
  const cols = B[0].length;
  const mid = B.length;
  const out = Array.from({ length: rows }, () => Array(cols).fill(0));
  for (let i = 0; i < rows; i++) {
    for (let k = 0; k < mid; k++) {
      for (let j = 0; j < cols; j++) {
        out[i][j] += A[i][k] * B[k][j];
      }
    }
  }
  return out;
}
function tCriticalApprox(z, df) {
  const z3 = z * z * z;
  const z5 = z3 * z * z;
  return z + (z3 + z) / (4 * df) + (5 * z5 + 16 * z3 + 3 * z) / (96 * df * df);
}
function tCritical80(df) {
  const d = Math.max(1, Math.floor(df));
  if (d <= 30) return T80_TABLE[d - 1];
  return tCriticalApprox(1.28155, d);
}
function tCritical90(df) {
  const d = Math.max(1, Math.floor(df));
  if (d <= 30) return T90_TABLE[d - 1];
  return tCriticalApprox(1.64485, d);
}
function chauvenetThresholdForN(n) {
  if (n <= 3) return 1.38;
  if (n <= 4) return 1.54;
  if (n <= 5) return 1.65;
  if (n <= 6) return 1.73;
  if (n <= 7) return 1.8;
  if (n <= 8) return 1.86;
  if (n <= 10) return 1.96;
  if (n <= 12) return 2.04;
  if (n <= 15) return 2.13;
  if (n <= 20) return 2.24;
  if (n <= 30) return 2.39;
  if (n <= 50) return 2.58;
  return 2.81;
}
function quantileSorted(sorted, q) {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== void 0) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}
function countSampleProvenance(active) {
  let offerCount = 0;
  let transactionCount = 0;
  let demoSamplesCount = 0;
  for (const s of active) {
    if (s.transactionType === "transacao") transactionCount++;
    else offerCount++;
    if (s.isDemo || s.source.trim().toUpperCase().startsWith("[DEMO]")) {
      demoSamplesCount++;
    }
  }
  const warnings = [];
  if (demoSamplesCount > 0) {
    warnings.push(
      `ATEN\xC7\xC3O: ${demoSamplesCount} amostra(s) demonstrativa(s) [DEMO] est\xE3o inclu\xEDdas neste c\xE1lculo. N\xE3o utilize este resultado como avalia\xE7\xE3o real.`
    );
  }
  if (offerCount > 0 && transactionCount > 0) {
    warnings.push(
      `Base mista detectada: ${offerCount} oferta(s) e ${transactionCount} transa\xE7\xE3o(\xF5es). Certifique-se de aplicar fator de oferta / elasticidade apenas \xE0s ofertas, conforme justificativa t\xE9cnica.`
    );
  }
  return { offerCount, transactionCount, demoSamplesCount, warnings };
}
function classifyPrecision(intervalAmplitudePct) {
  if (!Number.isFinite(intervalAmplitudePct) || intervalAmplitudePct <= 0) return "N\xE3o aplic\xE1vel";
  if (intervalAmplitudePct <= 30) return "Grau III (refer\xEAncia \u2264 30% \u2014 validar requisitos)";
  if (intervalAmplitudePct <= 40) return "Grau II (refer\xEAncia > 30% e \u2264 40% \u2014 validar requisitos)";
  if (intervalAmplitudePct <= 50) return "Grau I (refer\xEAncia > 40% e \u2264 50% \u2014 validar requisitos)";
  return "Sem grau de precis\xE3o (amplitude > 50% \u2014 justificar no diagn\xF3stico de mercado)";
}
function runFactorHomogenization(samples, subjectArea) {
  const warnings = [];
  const active = samples.filter((s) => !s.excluded && s.totalPrice > 0 && s.area > 0);
  const excludedCount = samples.length - active.length;
  const prov = countSampleProvenance(active);
  warnings.push(...prov.warnings);
  const homogenizedAll = samples.map((s) => {
    const rawUnitPrice = s.area > 0 ? s.totalPrice / s.area : 0;
    const fOffer = s.factorOffer && s.factorOffer > 0 ? s.factorOffer : 1;
    const fLoc = s.factorLocation && s.factorLocation > 0 ? s.factorLocation : 1;
    const fCons = s.factorConservation && s.factorConservation > 0 ? s.factorConservation : 1;
    const fArea = s.factorArea && s.factorArea > 0 ? s.factorArea : 1;
    const totalFactor = fOffer * fLoc * fCons * fArea;
    return {
      code: s.code,
      rawUnitPrice,
      homogenizedUnitPrice: rawUnitPrice * totalFactor,
      totalFactor,
      excluded: Boolean(s.excluded),
      withinSanitization: true
    };
  });
  if (active.length < 3) {
    warnings.push(
      "Quantidade insuficiente de amostras v\xE1lidas (m\xEDnimo 3 para tratamento por fatores). N\xE3o foi produzida estimativa central t\xE9cnica."
    );
    return {
      method: "comparativo_direto",
      mode: "homogeneizacao_fatores",
      modelName: "Tratamento por Fatores (Homogeneiza\xE7\xE3o)",
      validSamplesCount: active.length,
      excludedSamplesCount: excludedCount,
      offerCount: prov.offerCount,
      transactionCount: prov.transactionCount,
      demoSamplesCount: prov.demoSamplesCount,
      warnings,
      canReportCentralEstimate: false,
      sanitizationRange: { min: 0, max: 0, mean: 0, amplitudePct: 0 },
      estimatedUnitValue: 0,
      estimatedTotalValue: 0,
      interval80: { min: 0, max: 0, amplitudePct: 0 },
      arbitrio15: { min: 0, max: 0 },
      homogenizedSamples: homogenizedAll,
      framingGrade: "N\xE3o enquadrado (amostra insuficiente)",
      precisionGrade: "N\xE3o aplic\xE1vel",
      formulaTrace: [
        "PU_i = Pre\xE7o_i / \xC1rea_i",
        "PU_hom,i = PU_i \xD7 F_oferta \xD7 F_localiza\xE7\xE3o \xD7 F_conserva\xE7\xE3o \xD7 F_\xE1rea",
        "Saneamento: faixa fixa [0,70 \xD7 \u03BC ; 1,30 \xD7 \u03BC] acompanhada de diagn\xF3stico IQR e Chauvenet."
      ],
      inputHash: computeInputHash({ mode: "fatores", subjectArea, samples: active.map((s) => [s.code, s.totalPrice, s.area, s.factorOffer, s.factorLocation, s.factorConservation, s.factorArea]) }),
      calculatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
  }
  const activeItems = homogenizedAll.filter((h) => !h.excluded);
  const initialMean = activeItems.reduce((sum, h) => sum + h.homogenizedUnitPrice, 0) / activeItems.length;
  const initialVariance = activeItems.reduce((sum, h) => sum + Math.pow(h.homogenizedUnitPrice - initialMean, 2), 0) / (activeItems.length - 1);
  const initialSd = Math.sqrt(Math.max(0, initialVariance));
  const sortedPrices = [...activeItems.map((h) => h.homogenizedUnitPrice)].sort((a, b) => a - b);
  const q1 = quantileSorted(sortedPrices, 0.25);
  const q3 = quantileSorted(sortedPrices, 0.75);
  const iqr = q3 - q1;
  const iqrLower = Math.max(0, q1 - 1.5 * iqr);
  const iqrUpper = q3 + 1.5 * iqr;
  const chauvenetLimit = chauvenetThresholdForN(activeItems.length);
  const chauvenetFlaggedCodes = [];
  const excludedItems = [];
  const sanMin = initialMean * 0.7;
  const sanMax = initialMean * 1.3;
  homogenizedAll.forEach((h) => {
    if (!h.excluded) {
      h.withinSanitization = h.homogenizedUnitPrice >= sanMin && h.homogenizedUnitPrice <= sanMax;
      if (!h.withinSanitization) {
        const reason = `Fora da faixa fixa \xB130% [R$ ${sanMin.toFixed(2)} ; R$ ${sanMax.toFixed(2)}]/m\xB2`;
        h.sanitizationReason = reason;
        excludedItems.push({ code: h.code, unitPrice: h.homogenizedUnitPrice, reason });
      }
      if (initialSd > 0 && Math.abs(h.homogenizedUnitPrice - initialMean) / initialSd > chauvenetLimit) {
        chauvenetFlaggedCodes.push(h.code);
      }
      if (h.totalFactor < 0.5 || h.totalFactor > 2) {
        warnings.push(`Amostra ${h.code}: fator resultante ${h.totalFactor.toFixed(2)} fora da faixa usual (0,50 a 2,00).`);
      }
    }
  });
  if (chauvenetFlaggedCodes.length > 0) {
    warnings.push(
      `Diagn\xF3stico Chauvenet (|z| > ${chauvenetLimit.toFixed(2)}): ${chauvenetFlaggedCodes.join(", ")} sinalizada(s) como ponto(s) at\xEDpico(s) potencial(is).`
    );
  }
  const sanitized = homogenizedAll.filter((h) => !h.excluded && h.withinSanitization);
  if (sanitized.length < 3) {
    warnings.push(
      "Ap\xF3s saneamento (\xB130%), restaram menos de 3 amostras coerentes. Revise fatores ou amplie a pesquisa de mercado."
    );
  }
  const base = sanitized.length >= 3 ? sanitized : activeItems;
  const n = base.length;
  const mean = base.reduce((sum, h) => sum + h.homogenizedUnitPrice, 0) / n;
  const variance = base.reduce((sum, h) => sum + Math.pow(h.homogenizedUnitPrice - mean, 2), 0) / (n - 1);
  const stdDev = Math.sqrt(variance);
  const seMean = stdDev / Math.sqrt(n);
  const sePrediction = stdDev * Math.sqrt(1 + 1 / n);
  const t80 = tCritical80(n - 1);
  const halfWidthMean = t80 * seMean;
  const halfWidthPred = t80 * sePrediction;
  const min80 = Math.max(0, mean - halfWidthMean);
  const max80 = mean + halfWidthMean;
  const predMin80 = Math.max(0, mean - halfWidthPred);
  const predMax80 = mean + halfWidthPred;
  const amplitudePct = mean > 0 ? (max80 - min80) / mean * 100 : 0;
  const predAmplitudePct = mean > 0 ? (predMax80 - predMin80) / mean * 100 : 0;
  let framingGrade = "Grau I indicativo (verificar requisitos NBR 14653-2 \u2014 sem certifica\xE7\xE3o autom\xE1tica)";
  if (n >= 12 && sanitized.length === activeItems.length && warnings.length === 0) {
    framingGrade = "Grau III potencial (sujeito \xE0 valida\xE7\xE3o integral do avaliador)";
  } else if (n >= 5 && warnings.length === 0) {
    framingGrade = "Grau II potencial (sujeito \xE0 valida\xE7\xE3o integral do avaliador)";
  } else {
    warnings.push("O enquadramento apresentado \xE9 indicativo e exige confer\xEAncia integral dos demais crit\xE9rios normativos pelo respons\xE1vel t\xE9cnico.");
  }
  const estTotal = mean * subjectArea;
  const cv = mean > 0 ? stdDev / mean * 100 : 0;
  if (cv > 30) {
    warnings.push(`Coeficiente de varia\xE7\xE3o elevado (${cv.toFixed(1)}%). Amostra heterog\xEAnea \u2014 recomenda-se tratamento por infer\xEAncia estat\xEDstica.`);
  }
  return {
    method: "comparativo_direto",
    mode: "homogeneizacao_fatores",
    modelName: "Tratamento por Fatores (Homogeneiza\xE7\xE3o)",
    validSamplesCount: n,
    excludedSamplesCount: excludedCount + (activeItems.length - sanitized.length),
    offerCount: prov.offerCount,
    transactionCount: prov.transactionCount,
    demoSamplesCount: prov.demoSamplesCount,
    warnings,
    canReportCentralEstimate: sanitized.length >= 3,
    sanitizationRange: { min: sanMin, max: sanMax, mean: initialMean, amplitudePct: cv },
    sanitizationDiagnostics: {
      method: "Faixa fixa \xB130% sobre m\xE9dia homogeneizada (com diagn\xF3sticos complementares IQR e Chauvenet)",
      iqrLower,
      iqrUpper,
      chauvenetThreshold: chauvenetLimit,
      chauvenetFlaggedCodes,
      excludedItems
    },
    estimatedUnitValue: mean,
    estimatedTotalValue: estTotal,
    interval80: { min: min80 * subjectArea, max: max80 * subjectArea, amplitudePct },
    confidenceInterval80: { min: min80 * subjectArea, max: max80 * subjectArea, amplitudePct },
    predictionInterval80: { min: predMin80 * subjectArea, max: predMax80 * subjectArea, amplitudePct: predAmplitudePct },
    meanSe: seMean,
    predictionSe: sePrediction,
    arbitrio15: { min: estTotal * 0.85, max: estTotal * 1.15 },
    stdError: stdDev,
    homogenizedSamples: homogenizedAll,
    framingGrade,
    precisionGrade: classifyPrecision(amplitudePct),
    formulaTrace: [
      `n efetivo saneado = ${n} (ofertas = ${prov.offerCount}, transa\xE7\xF5es = ${prov.transactionCount}, exclu\xEDdas/fora faixa = ${excludedCount + (activeItems.length - sanitized.length)})`,
      `PU_hom,i = (Pre\xE7o_i / \xC1rea_i) \xD7 F_oferta \xD7 F_localiza\xE7\xE3o \xD7 F_conserva\xE7\xE3o \xD7 F_\xE1rea`,
      `Saneamento \xB130%: [R$ ${sanMin.toFixed(2)} ; R$ ${sanMax.toFixed(2)}]/m\xB2 | Diagn\xF3stico IQR: [R$ ${iqrLower.toFixed(2)} ; R$ ${iqrUpper.toFixed(2)}]/m\xB2`,
      `Estimativa pontual unit\xE1ria = R$ ${mean.toFixed(2)}/m\xB2 (DP = R$ ${stdDev.toFixed(2)}, CV = ${cv.toFixed(1)}%)`,
      `IC 80% m\xE9dia (t = ${t80.toFixed(3)}, gl = ${n - 1}): amplitude = ${amplitudePct.toFixed(1)}% | IP 80% individual: amplitude = ${predAmplitudePct.toFixed(1)}%`,
      `Valor Total (${subjectArea.toFixed(2)} m\xB2) = R$ ${estTotal.toFixed(2)}`
    ],
    inputHash: computeInputHash({ mode: "fatores", subjectArea, base }),
    calculatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}
function runMultipleLinearRegression(samples, subject) {
  const warnings = [];
  const active = samples.filter((s) => !s.excluded && s.totalPrice > 0 && s.area > 0);
  const excludedCount = samples.length - active.length;
  const prov = countSampleProvenance(active);
  warnings.push(...prov.warnings);
  const baseHom = samples.map((s) => ({
    code: s.code,
    rawUnitPrice: s.area > 0 ? s.totalPrice / s.area : 0,
    homogenizedUnitPrice: s.area > 0 ? s.totalPrice / s.area : 0,
    totalFactor: 1,
    excluded: Boolean(s.excluded),
    withinSanitization: true
  }));
  const areas = active.map((s) => s.area);
  const locs = active.map((s) => s.locationIndex ?? 1);
  const ages = active.map((s) => s.ageYears ?? 0);
  const hasVariance = (arr) => arr.length > 1 && Math.max(...arr) - Math.min(...arr) > 1e-9;
  const useArea = hasVariance(areas);
  const useLoc = hasVariance(locs);
  const useAge = hasVariance(ages);
  const varNames = ["Intercepto"];
  if (useArea) varNames.push("\xC1rea (m\xB2)");
  if (useLoc) varNames.push("\xCDndice Localiza\xE7\xE3o");
  if (useAge) varNames.push("Idade (anos)");
  const p = varNames.length;
  const k = p - 1;
  const n = active.length;
  if (n < p + 2) {
    warnings.push(
      `Graus de liberdade insuficientes para regress\xE3o m\xFAltipla (n=${n}, par\xE2metros=${p}, m\xEDnimo exigido n \u2265 ${p + 2}). Inclua mais amostras v\xE1lidas ou reduza vari\xE1veis.`
    );
    return {
      method: "comparativo_direto",
      mode: "regressao_linear",
      modelName: "Infer\xEAncia Estat\xEDstica \u2014 Regress\xE3o Linear M\xFAltipla (OLS)",
      validSamplesCount: n,
      excludedSamplesCount: excludedCount,
      offerCount: prov.offerCount,
      transactionCount: prov.transactionCount,
      demoSamplesCount: prov.demoSamplesCount,
      warnings,
      canReportCentralEstimate: false,
      sanitizationRange: { min: 0, max: 0, mean: 0, amplitudePct: 0 },
      estimatedUnitValue: 0,
      estimatedTotalValue: 0,
      interval80: { min: 0, max: 0, amplitudePct: 0 },
      arbitrio15: { min: 0, max: 0 },
      homogenizedSamples: baseHom,
      framingGrade: "N\xE3o enquadrado (n insuficiente)",
      precisionGrade: "N\xE3o aplic\xE1vel",
      formulaTrace: ["Modelo OLS: Y = X\u03B2 + \u03B5 (m\xEDnimo n \u2265 p + 2 para c\xE1lculo de vari\xE2ncia residual)"],
      inputHash: computeInputHash({ mode: "ols", subject, samples: active.map((s) => s.code) }),
      calculatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
  }
  const X = active.map((s) => {
    const row = [1];
    if (useArea) row.push(s.area);
    if (useLoc) row.push(s.locationIndex ?? 1);
    if (useAge) row.push(s.ageYears ?? 0);
    return row;
  });
  const Y = active.map((s) => s.totalPrice / s.area);
  const Xt = transpose(X);
  const XtX = multiplyMatrices(Xt, X);
  const XtXInv = invertMatrix(XtX);
  if (!XtXInv) {
    warnings.push(
      "Matriz X\u1D40X singular (multicolinearidade perfeita entre vari\xE1veis explicativas). Ajuste os dados ou utilize o m\xE9todo por fatores."
    );
    return {
      method: "comparativo_direto",
      mode: "regressao_linear",
      modelName: "Infer\xEAncia Estat\xEDstica \u2014 Regress\xE3o Linear M\xFAltipla (OLS)",
      validSamplesCount: n,
      excludedSamplesCount: excludedCount,
      offerCount: prov.offerCount,
      transactionCount: prov.transactionCount,
      demoSamplesCount: prov.demoSamplesCount,
      warnings,
      canReportCentralEstimate: false,
      sanitizationRange: { min: 0, max: 0, mean: 0, amplitudePct: 0 },
      estimatedUnitValue: 0,
      estimatedTotalValue: 0,
      interval80: { min: 0, max: 0, amplitudePct: 0 },
      arbitrio15: { min: 0, max: 0 },
      homogenizedSamples: baseHom,
      framingGrade: "Rejeitado (multicolinearidade)",
      precisionGrade: "N\xE3o aplic\xE1vel",
      formulaTrace: ["\u03B2 = (X\u1D40X)\u207B\xB9 X\u1D40Y \u2014 falhou por determin\xE2ncia nula"],
      inputHash: computeInputHash({ mode: "ols-singular", X, Y }),
      calculatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
  }
  const XtY = multiplyMatrixVector(Xt, Y);
  const beta = multiplyMatrixVector(XtXInv, XtY);
  const yMean = Y.reduce((a, b) => a + b, 0) / n;
  const yHat = X.map((row) => row.reduce((sum, xj, j) => sum + xj * beta[j], 0));
  const rawResiduals = Y.map((yi, i) => yi - yHat[i]);
  const sse = rawResiduals.reduce((sum, e) => sum + e * e, 0);
  const sst = Y.reduce((sum, yi) => sum + Math.pow(yi - yMean, 2), 0);
  const ssr = Math.max(0, sst - sse);
  const dfRes = n - p;
  const mse = dfRes > 0 ? sse / dfRes : 0;
  const stdError = Math.sqrt(mse);
  const rSquared = sst > 0 ? Math.max(0, Math.min(1, ssr / sst)) : 0;
  const adjustedRSquared = dfRes > 0 && sst > 0 ? 1 - sse / dfRes / (sst / (n - 1)) : 0;
  const fStatistic = k > 0 && mse > 0 ? ssr / k / mse : 0;
  const t90 = tCritical90(dfRes);
  const coefficients = varNames.map((name, j) => {
    const se = Math.sqrt(Math.max(0, mse * XtXInv[j][j]));
    const tStat = se > 0 ? beta[j] / se : 0;
    return {
      name,
      estimate: beta[j],
      stdError: se,
      tStatistic: tStat,
      significantAt90: Math.abs(tStat) >= t90
    };
  });
  const residuals = active.map((s, i) => {
    const stdRes = stdError > 0 ? rawResiduals[i] / stdError : 0;
    return {
      code: s.code,
      observed: Y[i],
      predicted: yHat[i],
      residual: rawResiduals[i],
      standardizedResidual: stdRes,
      isOutlier: Math.abs(stdRes) > 2
    };
  });
  const outlierCount = residuals.filter((r) => r.isOutlier).length;
  if (outlierCount > 0) {
    warnings.push(`${outlierCount} dado(s) com res\xEDduo padronizado |z| > 2,0 (poss\xEDvel outlier). Avaliar justificativa t\xE9cnica.`);
  }
  if (rSquared < 0.7) {
    warnings.push(`Coeficiente de determina\xE7\xE3o R\xB2 = ${rSquared.toFixed(3)} abaixo de 0,70. Poder explicativo moderado/baixo.`);
  }
  if (n < 3 * (k + 1)) {
    warnings.push(`Amostra abaixo da refer\xEAncia de 3\xD7(k+1) = ${3 * (k + 1)} dados para maior robustez inferencial.`);
  }
  const x0 = [1];
  if (useArea) x0.push(subject.area);
  if (useLoc) x0.push(subject.locationIndex);
  if (useAge) x0.push(subject.ageYears);
  const estUnit = x0.reduce((sum, xj, j) => sum + xj * beta[j], 0);
  const leverageVec = multiplyMatrixVector(XtXInv, x0);
  const leverage = Math.max(0, x0.reduce((sum, xj, j) => sum + xj * leverageVec[j], 0));
  const meanSe = stdError * Math.sqrt(leverage);
  const predictionSe = stdError * Math.sqrt(1 + leverage);
  const t80 = tCritical80(dfRes);
  const estTotal = estUnit * subject.area;
  const confHalfUnit = t80 * meanSe;
  const confMinTotal = Math.max(0, (estUnit - confHalfUnit) * subject.area);
  const confMaxTotal = (estUnit + confHalfUnit) * subject.area;
  const confAmplitudePct = estTotal > 0 ? (confMaxTotal - confMinTotal) / estTotal * 100 : 0;
  const predHalfUnit = t80 * predictionSe;
  const predMinTotal = Math.max(0, (estUnit - predHalfUnit) * subject.area);
  const predMaxTotal = (estUnit + predHalfUnit) * subject.area;
  const predAmplitudePct = estTotal > 0 ? (predMaxTotal - predMinTotal) / estTotal * 100 : 0;
  const extrapolatedVariables = [];
  if (useArea) {
    const minA = Math.min(...areas);
    const maxA = Math.max(...areas);
    if (subject.area < minA || subject.area > maxA) {
      extrapolatedVariables.push("\xC1rea (m\xB2)");
      warnings.push(
        `Extrapola\xE7\xE3o detectada: \xE1rea do avaliando (${subject.area} m\xB2) fora da fronteira amostral [${minA} ; ${maxA} m\xB2].`
      );
    }
  }
  if (useLoc) {
    const minL = Math.min(...locs);
    const maxL = Math.max(...locs);
    if (subject.locationIndex < minL || subject.locationIndex > maxL) {
      extrapolatedVariables.push("\xCDndice Localiza\xE7\xE3o");
      warnings.push(
        `Extrapola\xE7\xE3o detectada: \xEDndice de localiza\xE7\xE3o do avaliando (${subject.locationIndex.toFixed(2)}) fora da fronteira amostral [${minL.toFixed(2)} ; ${maxL.toFixed(2)}].`
      );
    }
  }
  if (useAge) {
    const minAge = Math.min(...ages);
    const maxAge = Math.max(...ages);
    if (subject.ageYears < minAge || subject.ageYears > maxAge) {
      extrapolatedVariables.push("Idade (anos)");
      warnings.push(
        `Extrapola\xE7\xE3o detectada: idade do avaliando (${subject.ageYears} anos) fora da fronteira amostral [${minAge} ; ${maxAge} anos].`
      );
    }
  }
  const sortedY = [...Y].sort((a, b) => a - b);
  const q1 = quantileSorted(sortedY, 0.25);
  const q3 = quantileSorted(sortedY, 0.75);
  const iqr = q3 - q1;
  const chauvenetLimit = chauvenetThresholdForN(n);
  const chauvenetFlaggedCodes = residuals.filter((r) => Math.abs(r.standardizedResidual) > chauvenetLimit).map((r) => r.code);
  let framingGrade = "Grau I indicativo (infer\xEAncia b\xE1sica \u2014 sem certifica\xE7\xE3o autom\xE1tica)";
  if (n >= 6 * (k + 1) && rSquared >= 0.75 && outlierCount === 0 && extrapolatedVariables.length === 0 && prov.demoSamplesCount === 0) {
    framingGrade = "Grau III potencial (sujeito \xE0 valida\xE7\xE3o integral de signific\xE2ncia F, p-valores e pressupostos)";
  } else if (n >= 4 * (k + 1) && rSquared >= 0.65 && extrapolatedVariables.length === 0) {
    framingGrade = "Grau II potencial (sujeito \xE0 valida\xE7\xE3o integral de pressupostos e res\xEDduos)";
  }
  return {
    method: "comparativo_direto",
    mode: "regressao_linear",
    modelName: `Regress\xE3o Linear M\xFAltipla (OLS \u2014 ${varNames.slice(1).join(", ") || "Intercepto"})`,
    validSamplesCount: n,
    excludedSamplesCount: excludedCount,
    offerCount: prov.offerCount,
    transactionCount: prov.transactionCount,
    demoSamplesCount: prov.demoSamplesCount,
    warnings,
    canReportCentralEstimate: estUnit > 0 && dfRes >= 2,
    sanitizationRange: {
      min: Math.min(...Y),
      max: Math.max(...Y),
      mean: yMean,
      amplitudePct: yMean > 0 ? (Math.max(...Y) - Math.min(...Y)) / yMean * 100 : 0
    },
    sanitizationDiagnostics: {
      method: "Res\xEDduos padronizados OLS (|z| > 2,0) + diagn\xF3stico complementar Chauvenet/IQR",
      iqrLower: Math.max(0, q1 - 1.5 * iqr),
      iqrUpper: q3 + 1.5 * iqr,
      chauvenetThreshold: chauvenetLimit,
      chauvenetFlaggedCodes,
      excludedItems: []
    },
    estimatedUnitValue: Math.max(0, estUnit),
    estimatedTotalValue: Math.max(0, estTotal),
    // A classificação normativa de precisão usa o intervalo de confiança da tendência central; o intervalo de predição permanece disponível separadamente.
    interval80: { min: confMinTotal, max: confMaxTotal, amplitudePct: confAmplitudePct },
    confidenceInterval80: { min: confMinTotal, max: confMaxTotal, amplitudePct: confAmplitudePct },
    predictionInterval80: { min: predMinTotal, max: predMaxTotal, amplitudePct: predAmplitudePct },
    meanSe,
    predictionSe,
    arbitrio15: { min: Math.max(0, estTotal * 0.85), max: Math.max(0, estTotal * 1.15) },
    rSquared,
    adjustedRSquared,
    fStatistic,
    stdError,
    extrapolatedVariables,
    coefficients,
    residuals,
    homogenizedSamples: baseHom,
    framingGrade,
    precisionGrade: classifyPrecision(confAmplitudePct),
    formulaTrace: [
      `Equa\xE7\xE3o estimada: PU = ${coefficients.map((c, idx) => `${idx === 0 ? "" : c.estimate >= 0 ? " + " : " - "}${Math.abs(c.estimate).toFixed(2)}${idx === 0 ? "" : ` \xD7 [${c.name}]`}`).join("")}`,
      `n = ${n} (ofertas = ${prov.offerCount}, transa\xE7\xF5es = ${prov.transactionCount}) | gl = ${dfRes} | t80 = ${t80.toFixed(3)} | t90 = ${t90.toFixed(3)}`,
      `R\xB2 = ${rSquared.toFixed(4)} | R\xB2 ajust. = ${adjustedRSquared.toFixed(4)} | F = ${fStatistic.toFixed(2)} | s = R$ ${stdError.toFixed(2)}/m\xB2`,
      `Alavancagem h\u2080 = ${leverage.toFixed(4)} | SE_m\xE9dia = R$ ${meanSe.toFixed(2)}/m\xB2 | SE_predi\xE7\xE3o = R$ ${predictionSe.toFixed(2)}/m\xB2`,
      `IC 80% m\xE9dia (E[Y|x\u2080]) amplitude = ${confAmplitudePct.toFixed(1)}% | IP 80% individual (Y|x\u2080) amplitude = ${predAmplitudePct.toFixed(1)}%`,
      `Valor Total estimado = R$ ${estTotal.toFixed(2)}`
    ],
    inputHash: computeInputHash({ mode: "ols", X, Y, subject }),
    calculatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}
function runEvolutivo(input) {
  const warnings = [];
  const ageRatio = Math.min(1, Math.max(0, input.apparentAge / Math.max(1, input.usefulLife)));
  const rRoss = 0.5 * (ageRatio + ageRatio * ageRatio);
  const cHeidecke = HEIDECKE_TABLE[input.heideckeCode];
  const depCoeff = Math.min(0.95, Math.max(0, rRoss + (1 - rRoss) * cHeidecke));
  const reproductionCostNew = input.builtArea * input.unitConstructionCost;
  const depreciatedBuildingValue = reproductionCostNew * (1 - depCoeff);
  const estimatedTotalValue = (input.landValue + depreciatedBuildingValue) * input.commercializationFactor;
  if (input.commercializationFactor < 0.7 || input.commercializationFactor > 1.35) {
    warnings.push("Fator de comercializa\xE7\xE3o fora da faixa usual (0,70 a 1,35). Justificar tecnicamente com pesquisa de mercado.");
  }
  if (input.apparentAge > input.usefulLife) {
    warnings.push("Idade aparente superior \xE0 vida \xFAtil referencial \u2014 coeficiente limitado para evitar deprecia\xE7\xE3o total.");
  }
  return {
    method: "evolutivo",
    modelName: "M\xE9todo Evolutivo (Ross-Heidecke)",
    landValue: input.landValue,
    reproductionCostNew,
    depreciationCoeff: depCoeff,
    depreciatedBuildingValue,
    commercializationFactor: input.commercializationFactor,
    estimatedTotalValue,
    estimatedUnitValue: input.builtArea > 0 ? estimatedTotalValue / input.builtArea : 0,
    warnings,
    formulaTrace: [
      `CRN (Custo Reedi\xE7\xE3o Novo) = ${input.builtArea.toFixed(2)} m\xB2 \xD7 R$ ${input.unitConstructionCost.toFixed(2)} = R$ ${reproductionCostNew.toFixed(2)}`,
      `Raz\xE3o de idade (x) = ${input.apparentAge}/${input.usefulLife} = ${ageRatio.toFixed(3)} | r(Ross) = ${rRoss.toFixed(4)}`,
      `Heidecke (${input.heideckeCode}) c = ${cHeidecke.toFixed(4)} | D = r + (1 - r)\xB7c = ${(depCoeff * 100).toFixed(2)}%`,
      `VB (Benfeitoria depreciada) = R$ ${depreciatedBuildingValue.toFixed(2)}`,
      `V_total = (V_T + V_B) \xD7 F_C = (R$ ${input.landValue.toFixed(2)} + R$ ${depreciatedBuildingValue.toFixed(2)}) \xD7 ${input.commercializationFactor.toFixed(2)} = R$ ${estimatedTotalValue.toFixed(2)}`
    ],
    inputHash: computeInputHash(input),
    calculatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}
function runInvolutivo(input) {
  const warnings = [];
  const hardCost = input.builtArea * input.constructionCostPerSqm;
  const bdiCost = hardCost * (input.bdiPct / 100);
  const taxesAndSalesCost = input.vgvTotal * (input.taxesAndSalesPct / 100);
  const developerMargin = input.vgvTotal * (input.developerMarginPct / 100);
  const nominalResidualLand = input.vgvTotal - hardCost - bdiCost - taxesAndSalesCost - developerMargin;
  const rate = input.monthlyDiscountRatePct / 100;
  const discountFactor = Math.pow(1 + rate, Math.max(0, input.projectMonths));
  const presentResidualLand = nominalResidualLand / discountFactor;
  if (nominalResidualLand <= 0) {
    warnings.push("Valor residual do terreno negativo ou nulo. Empreendimento invi\xE1vel sob as premissas informadas.");
  }
  if (input.projectMonths <= 0) {
    warnings.push("Prazo do empreendimento deve ser superior a zero meses para desconto adequado do fluxo.");
  }
  if (!Number.isFinite(input.landArea) || (input.landArea ?? 0) <= 0) {
    warnings.push("Informe a \xE1rea do terreno para calcular o valor residual unit\xE1rio corretamente.");
  }
  return {
    method: "involutivo",
    modelName: "M\xE9todo Involutivo (Residual Est\xE1tico / Descontado)",
    vgvTotal: input.vgvTotal,
    hardCost,
    bdiCost,
    taxesAndSalesCost,
    developerMargin,
    nominalResidualLand,
    presentResidualLand,
    estimatedUnitValue: (input.landArea ?? 0) > 0 ? presentResidualLand / (input.landArea ?? 1) : 0,
    warnings,
    formulaTrace: [
      `VGV total = R$ ${input.vgvTotal.toFixed(2)}`,
      `Custo direto de obra = R$ ${hardCost.toFixed(2)} | BDI (${input.bdiPct}%) = R$ ${bdiCost.toFixed(2)}`,
      `Tributos e comercializa\xE7\xE3o (${input.taxesAndSalesPct}%) = R$ ${taxesAndSalesCost.toFixed(2)}`,
      `Lucro/margem do incorporador (${input.developerMarginPct}%) = R$ ${developerMargin.toFixed(2)}`,
      `Residual nominal = R$ ${nominalResidualLand.toFixed(2)} | Desconto (${input.monthlyDiscountRatePct}% a.m., ${input.projectMonths} m) \u2192 R$ ${presentResidualLand.toFixed(2)}`
    ],
    inputHash: computeInputHash(input),
    calculatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}
function runCapitalizacaoRenda(input) {
  const warnings = [];
  const monthlyEffective = input.monthlyGrossRent * (1 - input.vacancyRatePct / 100);
  const monthlyNOI = monthlyEffective * (1 - input.operatingExpensesPct / 100);
  const annualNOI = monthlyNOI * 12;
  const monthlyCap = Math.max(1e-4, input.monthlyCapRatePct / 100);
  const annualCapRatePct = (Math.pow(1 + monthlyCap, 12) - 1) * 100;
  const directCapitalizationValue = monthlyNOI / monthlyCap;
  const disc = Math.max(1e-4, input.discountRateMonthlyPct / 100);
  let pvCashflows = 0;
  for (let m = 1; m <= input.projectionMonths; m++) {
    pvCashflows += monthlyNOI / Math.pow(1 + disc, m);
  }
  const pvResidual = input.residualSaleValue / Math.pow(1 + disc, Math.max(0, input.projectionMonths));
  const dcfPresentValue = pvCashflows + pvResidual;
  if (monthlyNOI <= 0) {
    warnings.push("Renda operacional l\xEDquida nula ou negativa. Verificar vac\xE2ncia e despesas operacionais.");
  }
  const sensitivity = [-1.5, -0.75, 0, 0.75, 1.5].map((delta) => {
    const rateAnnual = Math.max(2, annualCapRatePct + delta);
    return {
      annualRatePct: rateAnnual,
      value: annualNOI / (rateAnnual / 100)
    };
  });
  return {
    method: "capitalizacao_renda",
    modelName: "M\xE9todo da Capitaliza\xE7\xE3o da Renda (Direta + FCD)",
    annualNetOperatingIncome: annualNOI,
    monthlyNetOperatingIncome: monthlyNOI,
    annualCapRatePct,
    directCapitalizationValue,
    dcfPresentValue,
    sensitivity,
    warnings,
    formulaTrace: [
      `Aluguel bruto mensal = R$ ${input.monthlyGrossRent.toFixed(2)} | Vac\xE2ncia = ${input.vacancyRatePct}% | Despesas = ${input.operatingExpensesPct}%`,
      `NOI mensal = R$ ${monthlyNOI.toFixed(2)} | NOI anual = R$ ${annualNOI.toFixed(2)}`,
      `Capitaliza\xE7\xE3o direta (i = ${input.monthlyCapRatePct}% a.m. \u2248 ${annualCapRatePct.toFixed(2)}% a.a.) = R$ ${directCapitalizationValue.toFixed(2)}`,
      `FCD (${input.projectionMonths} meses a ${input.discountRateMonthlyPct}% a.m. + residual) = R$ ${dcfPresentValue.toFixed(2)}`
    ],
    inputHash: computeInputHash(input),
    calculatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}
var HEIDECKE_TABLE, T80_TABLE, T90_TABLE;
var init_valuationEngine = __esm({
  "src/engine/valuationEngine.ts"() {
    HEIDECKE_TABLE = {
      A: 0,
      B: 32e-4,
      C: 0.0252,
      D: 0.0809,
      E: 0.181,
      F: 0.332,
      G: 0.526,
      H: 0.752
    };
    T80_TABLE = [
      3.0777,
      1.8856,
      1.6377,
      1.5332,
      1.4759,
      1.4398,
      1.4149,
      1.3968,
      1.383,
      1.3722,
      1.3634,
      1.3562,
      1.3502,
      1.345,
      1.3406,
      1.3368,
      1.3334,
      1.3304,
      1.3277,
      1.3253,
      1.3232,
      1.3212,
      1.3195,
      1.3178,
      1.3163,
      1.315,
      1.3137,
      1.3125,
      1.3114,
      1.3104
    ];
    T90_TABLE = [
      6.3138,
      2.92,
      2.3534,
      2.1318,
      2.015,
      1.9432,
      1.8946,
      1.8595,
      1.8331,
      1.8125,
      1.7959,
      1.7823,
      1.7709,
      1.7613,
      1.7531,
      1.7459,
      1.7396,
      1.7341,
      1.7291,
      1.7247,
      1.7207,
      1.7171,
      1.7139,
      1.7109,
      1.7081,
      1.7056,
      1.7033,
      1.7011,
      1.6991,
      1.6973
    ];
  }
});

// src/engine/dossierIntelligence.ts
function getAdaptiveFieldsForType(category, propertyType) {
  const family = classifyPropertyFamily(category, propertyType);
  if (family === "rural") {
    return {
      family,
      showLandArea: true,
      showBuiltArea: true,
      showPrivateArea: false,
      showUsefulArea: false,
      showRuralAreaHa: true,
      showBedrooms: false,
      showBathrooms: false,
      showParkingSpaces: false,
      showFloors: false,
      showConstructiveStandard: false,
      showConservationState: true,
      showApparentAge: true,
      showTopography: true,
      showInfrastructure: true,
      suggestedTypes: ["Fazenda", "S\xEDtio", "Ch\xE1cara", "Gleba rural", "Haras"]
    };
  }
  if (family === "terreno") {
    return {
      family,
      showLandArea: true,
      showBuiltArea: false,
      showPrivateArea: false,
      showUsefulArea: false,
      showRuralAreaHa: false,
      showBedrooms: false,
      showBathrooms: false,
      showParkingSpaces: false,
      showFloors: false,
      showConstructiveStandard: false,
      showConservationState: false,
      showApparentAge: false,
      showTopography: true,
      showInfrastructure: true,
      suggestedTypes: ["Terreno urbano", "Lote", "Gleba urbana"]
    };
  }
  if (family === "industrial") {
    return {
      family,
      showLandArea: true,
      showBuiltArea: true,
      showPrivateArea: false,
      showUsefulArea: true,
      showRuralAreaHa: false,
      showBedrooms: false,
      showBathrooms: true,
      showParkingSpaces: true,
      showFloors: true,
      showConstructiveStandard: true,
      showConservationState: true,
      showApparentAge: true,
      showTopography: true,
      showInfrastructure: true,
      suggestedTypes: ["Galp\xE3o industrial", "Armaz\xE9m", "Dep\xF3sito", "F\xE1brica"]
    };
  }
  if (family === "comercial") {
    return {
      family,
      showLandArea: true,
      showBuiltArea: true,
      showPrivateArea: true,
      showUsefulArea: true,
      showRuralAreaHa: false,
      showBedrooms: false,
      showBathrooms: true,
      showParkingSpaces: true,
      showFloors: true,
      showConstructiveStandard: true,
      showConservationState: true,
      showApparentAge: true,
      showTopography: false,
      showInfrastructure: true,
      suggestedTypes: ["Sala comercial", "Loja", "Pr\xE9dio comercial", "Conjunto comercial"]
    };
  }
  const isApartmentLike = /(apartamento|apto|cobertura|kitnet|studio|flat|duplex|triplex)/.test(
    normalizeText(propertyType)
  );
  return {
    family,
    showLandArea: !isApartmentLike,
    showBuiltArea: true,
    showPrivateArea: true,
    showUsefulArea: true,
    showRuralAreaHa: false,
    showBedrooms: true,
    showBathrooms: true,
    showParkingSpaces: true,
    showFloors: !isApartmentLike,
    showConstructiveStandard: true,
    showConservationState: true,
    showApparentAge: true,
    showTopography: !isApartmentLike,
    showInfrastructure: true,
    suggestedTypes: ["Apartamento", "Casa", "Sobrado", "Cobertura", "Studio", "Condom\xEDnio"]
  };
}
function computeProgressiveRadiusPlan(category, propertyType) {
  const family = classifyPropertyFamily(category, propertyType);
  if (family === "rural") {
    return {
      initialKm: 15,
      expansionStepsKm: [15, 40, 100],
      maxKm: 100,
      rationale: "Im\xF3veis rurais demandam raios regionais maiores mantendo compatibilidade de uso e solo."
    };
  }
  if (family === "industrial") {
    return {
      initialKm: 3,
      expansionStepsKm: [3, 8, 20],
      maxKm: 20,
      rationale: "Ativos industriais/log\xEDsticos competem em eixos vi\xE1rios regionais mais amplos."
    };
  }
  if (family === "comercial") {
    return {
      initialKm: 1.5,
      expansionStepsKm: [1.5, 4, 10],
      maxKm: 10,
      rationale: "Ativos comerciais priorizam vizinhan\xE7a imediata antes de expandir para polos semelhantes."
    };
  }
  if (family === "terreno") {
    return {
      initialKm: 2,
      expansionStepsKm: [2, 5, 12],
      maxKm: 12,
      rationale: "Terrenos urbanos iniciam no bairro/regi\xE3o imediata e expandem gradualmente se necess\xE1rio."
    };
  }
  return {
    initialKm: 1,
    expansionStepsKm: [1, 3, 8],
    maxKm: 8,
    rationale: "Residenciais urbanos priorizam entorno imediato para preservar homogeneidade locacional."
  };
}
function hasSufficientLocationForSearch(property) {
  const hasCity = Boolean(property.city && property.city.trim().length >= 2);
  const hasState = Boolean(property.state && property.state.trim().length === 2);
  const hasStreet = Boolean((property.street || property.address || "").trim().length >= 3);
  const hasZip = Boolean((property.zipCode || "").replace(/\D/g, "").length === 8);
  const hasCoords = typeof property.latitude === "number" && Number.isFinite(property.latitude) && typeof property.longitude === "number" && Number.isFinite(property.longitude);
  const missing = [];
  if (!hasCity) missing.push("Munic\xEDpio");
  if (!hasState) missing.push("UF");
  if (!hasStreet && !hasZip) missing.push("Logradouro ou CEP");
  if (hasCity && hasState && (hasCoords || hasStreet || hasZip)) {
    return { sufficient: true, precisionLevel: hasCoords ? "completa" : "parcial", missing };
  }
  if (hasCity && hasState) {
    return { sufficient: true, precisionLevel: "parcial", missing };
  }
  return { sufficient: false, precisionLevel: "insuficiente", missing };
}
function evaluateDossierCompleteness(input) {
  const { property, documents, evidence, jobs, researchRuns, researchCandidates } = input;
  const adaptive = getAdaptiveFieldsForType(property.category, property.propertyType);
  const linkedJobs = jobs.filter((j) => j.propertyId === property.id);
  const valuationJobs = linkedJobs.filter((j) => j.modality.startsWith("avaliacao"));
  const latestRun = researchRuns[0];
  const researchStatus = property.marketResearchStatus ?? latestRun?.status ?? "aguardando_pesquisa";
  const countFilled = (vals) => vals.filter((v) => v !== void 0 && v !== null && String(v).trim() !== "").length;
  const pendingItems = [];
  const idVals = [property.title, property.category, property.propertyType, property.purpose, property.requesterName || property.clientId];
  const idFilled = countFilled(idVals);
  const idStatus = idFilled >= 4 ? "completo" : idFilled >= 2 ? "pendente" : "nao_informado";
  if (!property.purpose) pendingItems.push("Finalidade da avalia\xE7\xE3o");
  const locVals = [
    property.zipCode,
    property.street || property.address,
    property.neighborhood,
    property.city,
    property.state,
    property.latitude,
    property.longitude
  ];
  const locFilled = countFilled(locVals);
  const locStatus = property.city && property.state && (property.street || property.address) && property.latitude !== void 0 ? "completo" : property.city && property.state ? "pendente" : "nao_informado";
  if (property.latitude === void 0 || property.longitude === void 0) {
    pendingItems.push("Georreferenciamento (coordenadas do im\xF3vel)");
  }
  if (!property.neighborhood) pendingItems.push("Bairro / distrito");
  const physVals = [];
  if (adaptive.showLandArea) physVals.push(property.landArea);
  if (adaptive.showBuiltArea) physVals.push(property.builtArea);
  if (adaptive.showPrivateArea) physVals.push(property.privateArea);
  if (adaptive.showRuralAreaHa) physVals.push(property.ruralAreaHa);
  if (adaptive.showBedrooms) physVals.push(property.bedrooms);
  if (adaptive.showBathrooms) physVals.push(property.bathrooms);
  if (adaptive.showParkingSpaces) physVals.push(property.parkingSpaces);
  if (adaptive.showConstructiveStandard) physVals.push(property.constructiveStandard);
  if (adaptive.showConservationState) physVals.push(property.conservationState);
  if (adaptive.showApparentAge) physVals.push(property.apparentAge);
  const physFilled = countFilled(physVals);
  const physTotal = Math.max(1, physVals.length);
  const hasArea = Boolean(property.privateArea || property.builtArea || property.landArea || property.ruralAreaHa);
  const physStatus = physFilled >= Math.ceil(physTotal * 0.7) && hasArea ? "completo" : physFilled > 0 ? "pendente" : "nao_informado";
  if (!hasArea) pendingItems.push("\xC1rea de refer\xEAncia do im\xF3vel");
  const docStatus = documents.some((d) => d.category === "matricula_registro" || d.category === "escritura") ? "completo" : documents.length > 0 ? "pendente" : "nao_informado";
  if (documents.length === 0) pendingItems.push("Documenta\xE7\xE3o registral (matr\xEDcula, inscri\xE7\xE3o ou plantas)");
  const evStatus = evidence.length >= 2 ? "completo" : evidence.length === 1 ? "pendente" : "nao_informado";
  if (evidence.length === 0) pendingItems.push("Fotografias e evid\xEAncias de vistoria");
  let mrStatus;
  let mrNote = "";
  if (researchStatus === "pesquisando") {
    mrStatus = "em_processamento";
    mrNote = "Consulta em segundo plano em andamento.";
  } else if (researchStatus === "concluida" && researchCandidates.length > 0) {
    mrStatus = "completo";
    mrNote = `${researchCandidates.length} refer\xEAncia(s) identificada(s).`;
  } else if (researchStatus === "parcial") {
    mrStatus = "pendente";
    mrNote = "Cobertura parcial \u2014 algumas fontes falharam ou n\xE3o t\xEAm dados para o munic\xEDpio.";
  } else if (researchStatus === "sem_referencias") {
    mrStatus = "indisponivel";
    mrNote = "Nenhuma fonte p\xFAblica gratuita retornou dados utiliz\xE1veis para esta regi\xE3o.";
    pendingItems.push("Pesquisa manual complementar de mercado");
  } else if (researchStatus === "falha_temporaria") {
    mrStatus = "pendente";
    mrNote = "Falha tempor\xE1ria \u2014 pronta para retomada.";
    pendingItems.push("Retomar pesquisa de mercado");
  } else if (researchStatus === "desatualizada") {
    mrStatus = "pendente";
    mrNote = "Dados do im\xF3vel alterados ap\xF3s a \xFAltima pesquisa.";
    pendingItems.push("Atualizar pesquisa de mercado");
  } else {
    mrStatus = "nao_informado";
    mrNote = "Aguardando localiza\xE7\xE3o suficiente ou disparo inicial.";
  }
  const incorporatedCount = input.samplesCount ?? researchCandidates.filter((c) => c.reviewStatus === "incorporado").length;
  const sampleStatus = incorporatedCount >= 3 ? "completo" : incorporatedCount > 0 ? "pendente" : "nao_informado";
  if (incorporatedCount < 3) pendingItems.push("Amostras comparativas incorporadas (m\xEDn. 3 para avalia\xE7\xE3o comparativa)");
  const hasCalc = Boolean(input.hasCalculation || valuationJobs.some((j) => typeof j.estimatedValue === "number" && j.estimatedValue > 0));
  const statStatus = hasCalc ? "completo" : valuationJobs.length > 0 ? "pendente" : "nao_informado";
  const evalStatus = valuationJobs.some((j) => j.status === "aprovado" || j.status === "emitido" || j.status === "retificado") ? "completo" : valuationJobs.length > 0 ? "pendente" : "nao_informado";
  const methStatus = valuationJobs.some((j) => Boolean(j.valuationMethod)) ? "completo" : "nao_informado";
  const reports = input.reports ?? [];
  const hasConclusions = reports.some((r) => Boolean(r.conclusions && r.conclusions.trim().length >= 10));
  const conclStatus = hasConclusions ? "completo" : "nao_informado";
  const issuedCount = reports.filter((r) => r.status === "emitido" || r.status === "retificado").length;
  const reportStatus = issuedCount > 0 ? "completo" : reports.length > 0 ? "pendente" : "nao_informado";
  const sections = [
    { key: "identificacao", label: "Identifica\xE7\xE3o", status: idStatus, filledCount: idFilled, totalCount: idVals.length },
    { key: "localizacao", label: "Localiza\xE7\xE3o", status: locStatus, filledCount: locFilled, totalCount: locVals.length },
    { key: "caracterizacao", label: "Caracter\xEDsticas f\xEDsicas", status: physStatus, filledCount: physFilled, totalCount: physTotal },
    { key: "documentacao", label: "Documenta\xE7\xE3o", status: docStatus, filledCount: documents.length, totalCount: Math.max(1, documents.length) },
    { key: "evidencias", label: "Fotografias e evid\xEAncias", status: evStatus, filledCount: evidence.length, totalCount: Math.max(2, evidence.length) },
    { key: "pesquisa", label: "Pesquisa de mercado", status: mrStatus, filledCount: researchCandidates.length, totalCount: Math.max(1, researchCandidates.length), note: mrNote },
    { key: "amostras", label: "Amostras comparativas", status: sampleStatus, filledCount: incorporatedCount, totalCount: Math.max(3, incorporatedCount) },
    { key: "estatistica", label: "Tratamento estat\xEDstico", status: statStatus, filledCount: hasCalc ? 1 : 0, totalCount: 1 },
    { key: "avaliacao", label: "Avalia\xE7\xE3o", status: evalStatus, filledCount: valuationJobs.length, totalCount: Math.max(1, valuationJobs.length) },
    { key: "metodologia", label: "Metodologia", status: methStatus, filledCount: methStatus === "completo" ? 1 : 0, totalCount: 1 },
    { key: "conclusoes", label: "Conclus\xF5es", status: conclStatus, filledCount: hasConclusions ? 1 : 0, totalCount: 1 },
    { key: "laudo", label: "Laudo e documentos emitidos", status: reportStatus, filledCount: issuedCount, totalCount: Math.max(1, issuedCount) }
  ];
  const applicable = sections.filter((s) => s.status !== "nao_aplicavel");
  const completedSections = applicable.filter((s) => s.status === "completo").length;
  const completionPct = applicable.length > 0 ? Math.round(completedSections / applicable.length * 100) : 0;
  return {
    sections,
    completionPct,
    completedSections,
    applicableSections: applicable.length,
    pendingItems: Array.from(new Set(pendingItems)),
    disclaimer: "O percentual de preenchimento mede apenas a completude informacional do dossi\xEA e n\xE3o representa aprova\xE7\xE3o t\xE9cnica nem conformidade normativa autom\xE1tica."
  };
}
function validateReportReadinessForEmission(params) {
  const blockers = [];
  if (params.modality && !params.modality.startsWith("avaliacao")) {
    if (!params.property) blockers.push("Im\xF3vel n\xE3o vinculado ao trabalho t\xE9cnico.");
    if ((params.findingsCount ?? 0) < 1) blockers.push("Registre ao menos uma constata\xE7\xE3o t\xE9cnica antes da emiss\xE3o.");
    if ((params.photoCount ?? 0) < 1) blockers.push("Anexe ao menos uma fotografia ou evid\xEAncia visual antes da emiss\xE3o.");
    return { ready: blockers.length === 0, blockers };
  }
  if (!params.valuationMethod) {
    blockers.push("M\xE9todo de avalia\xE7\xE3o n\xE3o definido no trabalho t\xE9cnico.");
  }
  if (!params.property) {
    blockers.push("Im\xF3vel n\xE3o vinculado ao trabalho t\xE9cnico.");
  } else {
    if (!params.property.city || !params.property.state) {
      blockers.push("Munic\xEDpio e UF do im\xF3vel s\xE3o obrigat\xF3rios.");
    }
    const hasArea = Boolean(
      params.property.privateArea || params.property.builtArea || params.property.landArea || params.property.ruralAreaHa
    );
    if (!hasArea) {
      blockers.push("\xC1rea de refer\xEAncia do im\xF3vel n\xE3o informada.");
    }
  }
  const pricedSamples = params.samples.filter((s) => !s.excluded && s.totalPrice > 0 && s.area > 0);
  const activeSamples = pricedSamples.filter((s) => Boolean(s.source?.trim()));
  if (activeSamples.length !== pricedSamples.length) {
    blockers.push("Existem amostras sem identifica\xE7\xE3o de origem verific\xE1vel.");
  }
  const uniqueSampleKeys = new Set(
    activeSamples.map((sample) => {
      const listingUrl = sample.listingUrl?.trim().toLowerCase().replace(/[?#].*$/, "").replace(/\/$/, "");
      if (listingUrl) return `url:${listingUrl}`;
      if (sample.externalId) return `external:${(sample.providerId || sample.source).trim().toLowerCase()}:${sample.externalId.trim()}`;
      return [
        sample.source.trim().toLowerCase(),
        (sample.address || "").trim().toLowerCase(),
        sample.latitude ?? "",
        sample.longitude ?? "",
        sample.totalPrice,
        sample.area
      ].join("|");
    })
  );
  if (params.valuationMethod === "comparativo_direto" && uniqueSampleKeys.size < 3) {
    blockers.push("M\xE9todo comparativo direto exige ao menos 3 compar\xE1veis independentes, com origem ou identifica\xE7\xE3o distinta.");
  }
  if (!params.hasSavedCalculation) {
    blockers.push("Nenhuma mem\xF3ria de c\xE1lculo salva para fundamentar a conclus\xE3o.");
  }
  const demoCount = activeSamples.filter(
    (s) => s.isDemo || s.source.trim().toUpperCase().startsWith("[DEMO]")
  ).length;
  if (demoCount > 0) {
    blockers.push(`Existem ${demoCount} amostra(s) demonstrativa(s) [DEMO] ativas \u2014 substitua por dados reais antes de emitir.`);
  }
  return { ready: blockers.length === 0, blockers };
}
var init_dossierIntelligence = __esm({
  "src/engine/dossierIntelligence.ts"() {
    init_marketResearchEngine();
    init_valuationEngine();
  }
});

// src/server/geocodeService.ts
async function fetchJsonSafe(url, timeoutMs = TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url.toString(), {
      method: "GET",
      headers: {
        Accept: "application/json",
        "User-Agent": USER_AGENT
      },
      redirect: "error",
      signal: controller.signal
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}
function cleanCep(raw) {
  return (raw ?? "").replace(/\D/g, "").slice(0, 8);
}
async function findIbgeMunicipality(city, state) {
  const uf = state.trim().toUpperCase();
  const cityNorm = normalizeText(city);
  if (!/^[A-Z]{2}$/.test(uf) || cityNorm.length < 2) return null;
  const now = Date.now();
  let cached = ibgeCityCache.get(uf);
  if (!cached || cached.expiresAt < now) {
    const url = validateSafeOutboundHttpsUrl(
      `https://servicodados.ibge.gov.br/api/v1/localidades/estados/${uf}/municipios`,
      ["servicodados.ibge.gov.br"]
    );
    if (!url) return null;
    try {
      const data = await fetchJsonSafe(url);
      const cities = Array.isArray(data) ? data.filter((c) => typeof c?.id === "number" && typeof c?.nome === "string").map((c) => ({ id: c.id, nome: c.nome })) : [];
      cached = { expiresAt: now + CACHE_TTL_MS * 4, cities };
      ibgeCityCache.set(uf, cached);
    } catch {
      return null;
    }
  }
  const found = cached.cities.find((c) => normalizeText(c.nome) === cityNorm);
  return found ? { id: found.id, nome: found.nome, uf } : null;
}
async function lookupAndGeocodeBrazilianAddress(input) {
  const cep = cleanCep(input.zipCode);
  const cacheKey = `${cep}|${normalizeText(input.street)}|${normalizeText(input.streetNumber)}|${normalizeText(input.neighborhood)}|${normalizeText(input.city)}|${(input.state || "").toUpperCase()}`;
  const cached = geocodeCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }
  const sources = [];
  const warnings = [];
  let street = input.street?.trim() || void 0;
  const streetNumber = input.streetNumber?.trim() || void 0;
  let neighborhood = input.neighborhood?.trim() || void 0;
  let city = input.city?.trim() || "";
  let state = (input.state || "").trim().toUpperCase();
  let ibgeCode;
  let latitude;
  let longitude;
  let precision = "nenhuma";
  if (cep.length === 8) {
    let cepResolved = false;
    const viaCepUrl = validateSafeOutboundHttpsUrl(
      `https://viacep.com.br/ws/${cep}/json/`,
      ["viacep.com.br"]
    );
    if (viaCepUrl) {
      try {
        const data = await fetchJsonSafe(viaCepUrl);
        if (data && !data.erro && data.localidade && data.uf) {
          street = street || data.logradouro?.trim() || void 0;
          neighborhood = neighborhood || data.bairro?.trim() || void 0;
          city = city || data.localidade.trim();
          state = state || data.uf.trim().toUpperCase();
          ibgeCode = data.ibge?.trim() || void 0;
          sources.push("ViaCEP");
          cepResolved = true;
        }
      } catch {
        warnings.push("ViaCEP indispon\xEDvel no momento; tentando fallback gratuito.");
      }
    }
    if (!cepResolved) {
      const brasilApiUrl = validateSafeOutboundHttpsUrl(
        `https://brasilapi.com.br/api/cep/v2/${cep}`,
        ["brasilapi.com.br"]
      );
      if (brasilApiUrl) {
        try {
          const data = await fetchJsonSafe(brasilApiUrl);
          if (data?.city && data?.state) {
            street = street || data.street?.trim() || void 0;
            neighborhood = neighborhood || data.neighborhood?.trim() || void 0;
            city = city || data.city.trim();
            state = state || data.state.trim().toUpperCase();
            const lat = Number(data.location?.coordinates?.latitude);
            const lng = Number(data.location?.coordinates?.longitude);
            if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
              latitude = lat;
              longitude = lng;
              precision = street ? "logradouro" : "bairro";
            }
            sources.push("BrasilAPI CEP v2");
            cepResolved = true;
          }
        } catch {
          warnings.push("N\xE3o foi poss\xEDvel resolver o CEP nas bases gratuitas (ViaCEP/BrasilAPI).");
        }
      }
    }
  }
  if (!ibgeCode && city && state) {
    const mun = await findIbgeMunicipality(city, state);
    if (mun) {
      ibgeCode = String(mun.id);
      city = mun.nome;
      state = mun.uf;
      sources.push("IBGE Localidades");
    } else {
      warnings.push(`Munic\xEDpio "${city}/${state}" n\xE3o confirmado na base IBGE \u2014 verifique a grafia.`);
    }
  }
  if (latitude === void 0 && city && state) {
    const queryParts = [
      street ? `${street}${streetNumber ? `, ${streetNumber}` : ""}` : "",
      neighborhood || "",
      city,
      state,
      "Brasil"
    ].filter(Boolean);
    const nomUrl = validateSafeOutboundHttpsUrl(
      "https://nominatim.openstreetmap.org/search",
      ["nominatim.openstreetmap.org"]
    );
    if (nomUrl) {
      nomUrl.searchParams.set("format", "jsonv2");
      nomUrl.searchParams.set("limit", "1");
      nomUrl.searchParams.set("countrycodes", "br");
      nomUrl.searchParams.set("q", queryParts.join(", "));
      try {
        const items = await fetchJsonSafe(nomUrl);
        const first = Array.isArray(items) ? items[0] : void 0;
        const lat = Number(first?.lat);
        const lon = Number(first?.lon);
        if (first && Number.isFinite(lat) && Number.isFinite(lon)) {
          latitude = Number(lat.toFixed(6));
          longitude = Number(lon.toFixed(6));
          if (streetNumber && (first.addresstype === "building" || first.addresstype === "house" || first.type === "house")) {
            precision = "exata";
          } else if (street) {
            precision = "logradouro";
          } else if (neighborhood) {
            precision = "bairro";
          } else {
            precision = "municipio";
          }
          sources.push("OpenStreetMap Nominatim");
        } else {
          warnings.push("Endere\xE7o n\xE3o localizado automaticamente no OpenStreetMap; voc\xEA pode informar coordenadas manualmente.");
        }
      } catch {
        warnings.push("Servi\xE7o gratuito de geocodifica\xE7\xE3o (Nominatim) temporariamente indispon\xEDvel.");
      }
    }
  }
  const normalizedParts = [
    street ? `${street}${streetNumber ? `, ${streetNumber}` : ""}` : "",
    neighborhood || "",
    city && state ? `${city}/${state}` : city,
    cep.length === 8 ? `CEP ${cep.slice(0, 5)}-${cep.slice(5)}` : ""
  ].filter(Boolean);
  const result = {
    normalizedAddress: normalizedParts.join(" \xB7 "),
    street,
    streetNumber,
    neighborhood,
    city,
    state,
    zipCode: cep.length === 8 ? `${cep.slice(0, 5)}-${cep.slice(5)}` : input.zipCode?.trim() || void 0,
    ibgeCode,
    latitude,
    longitude,
    precision,
    sources,
    warnings,
    queriedAtIso: (/* @__PURE__ */ new Date()).toISOString()
  };
  if (sources.length > 0) {
    geocodeCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, value: result });
  }
  return result;
}
var TIMEOUT_MS, USER_AGENT, geocodeCache, ibgeCityCache, CACHE_TTL_MS;
var init_geocodeService = __esm({
  "src/server/geocodeService.ts"() {
    init_marketResearchEngine();
    init_marketResearch();
    TIMEOUT_MS = 8e3;
    USER_AGENT = "BaseTecnica/1.0 (plataforma-avaliacao-imobiliaria; contato: suporte)";
    geocodeCache = /* @__PURE__ */ new Map();
    ibgeCityCache = /* @__PURE__ */ new Map();
    CACHE_TTL_MS = 1e3 * 60 * 60 * 6;
  }
});

// src/server/marketResearch.ts
function validateSafeOutboundHttpsUrl(rawUrl, allowedHosts) {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase();
    if (host === "localhost" || host === "0.0.0.0" || host.endsWith(".local") || host.endsWith(".internal") || host.startsWith("127.") || host.startsWith("10.") || host.startsWith("192.168.") || host.startsWith("169.254.") || /^172\.(1[6-9]|2\d|3[01])\./.test(host) || host === "[::1]" || host.startsWith("[fc") || host.startsWith("[fd") || host.startsWith("[fe80:")) {
      return null;
    }
    if (allowedHosts && allowedHosts.length > 0) {
      const allowed = allowedHosts.some(
        (h) => host === h.toLowerCase() || host.endsWith(`.${h.toLowerCase()}`)
      );
      if (!allowed) return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
async function fetchJsonWithTimeout(url, init = {}, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url.toString(), {
      ...init,
      headers: {
        Accept: "application/json",
        "User-Agent": USER_AGENT2,
        ...init.headers || {}
      },
      redirect: "error",
      signal: controller.signal
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}
function classifyCatalogDatasetNature(title, notes) {
  const txt = normalizeText(`${title} ${notes}`);
  if (/(itbi|transacao|transmissao imobiliaria|escritura)/.test(txt)) return "outra_referencia";
  if (/(iptu|valor venal|planta generica|cadastro imobiliario|cadastro tecnico)/.test(txt)) {
    return "cadastro_imobiliario";
  }
  if (/(indice|estatistica|censo|ibge|media|historico de precos|fipezap|sidra)/.test(txt)) {
    return "estatistica_agregada";
  }
  return "outra_referencia";
}
async function queryCkanCatalogDiscovery(catalog, criteria) {
  const url = validateSafeOutboundHttpsUrl(catalog.packageSearchUrl, [catalog.host]);
  if (!url) {
    return { status: "erro", listings: [], message: "URL do cat\xE1logo CKAN bloqueada por seguran\xE7a SSRF." };
  }
  const query = catalog.scope === "nacional" ? `ITBI OR IPTU OR "valor venal" OR imobiliario ${criteria.city}` : 'ITBI OR IPTU OR "valor venal" OR imoveis';
  url.searchParams.set("q", query);
  url.searchParams.set("rows", "8");
  const data = await fetchJsonWithTimeout(url, {}, 7500);
  const datasets = Array.isArray(data?.result?.results) ? data.result.results : [];
  if (!data?.success || datasets.length === 0) {
    return {
      status: "vazio",
      listings: [],
      message: `Nenhum conjunto p\xFAblico imobili\xE1rio localizado em ${catalog.name} para ${criteria.city}/${criteria.state}.`
    };
  }
  const listings = datasets.filter((d) => Boolean(d?.title || d?.name)).map((d) => {
    const title = String(d.title || d.name || "Conjunto de dados aberto").trim();
    const notes = String(d.notes || "").replace(/<[^>]+>/g, "").trim();
    const dataNature = classifyCatalogDatasetNature(title, notes);
    const slug = d.name || d.id || "";
    return {
      providerId: catalog.providerId,
      sourceName: `${catalog.name}${d.organization?.title ? ` \xB7 ${d.organization.title}` : ""}`,
      externalId: d.id || slug || void 0,
      listingUrl: slug ? `${catalog.portalBase}/${encodeURIComponent(slug)}` : catalog.portalBase,
      title: title.slice(0, 220),
      description: notes.slice(0, 600) || "Conjunto de dados p\xFAblico descoberto em cat\xE1logo oficial aberto.",
      propertyCategory: criteria.propertyCategory,
      transactionType: "referencia",
      dataNature,
      usageTerms: d.license_title || "Licen\xE7a p\xFAblica do portal oficial (verificar termos na fonte).",
      confidenceLevel: "informativa",
      limitations: "Refer\xEAncia de cat\xE1logo/base p\xFAblica \u2014 N\xC3O \xE9 an\xFAncio individual nem transa\xE7\xE3o unit\xE1ria pronta para regress\xE3o. Requer inspe\xE7\xE3o e extra\xE7\xE3o do conjunto oficial.",
      city: criteria.city,
      state: criteria.state,
      publishedAt: d.metadata_modified ? d.metadata_modified.slice(0, 10) : void 0
    };
  });
  return {
    status: listings.length > 0 ? "sucesso" : "vazio",
    listings,
    message: `${listings.length} fonte(s)/conjunto(s) p\xFAblico(s) descoberto(s) em ${catalog.name}.`
  };
}
function listMarketProviderStatuses(_city, _state) {
  return [
    {
      providerId: "ibge_localidades",
      name: "IBGE Localidades",
      kind: "estatistica_oficial",
      dataNature: "estatistica_agregada",
      transactionType: "misto",
      configured: true,
      coverageNote: "Identifica\xE7\xE3o territorial oficial para os munic\xEDpios brasileiros.",
      requiresContract: false,
      envVarsRequired: [],
      limitations: "Fornece identifica\xE7\xE3o territorial; n\xE3o fornece pre\xE7os individuais de im\xF3veis.",
      usageTerms: "API p\xFAblica oficial do IBGE."
    },
    {
      providerId: "dados_gov_br_ckan",
      name: "Portal Brasileiro de Dados Abertos",
      kind: "catalogo_descoberta",
      dataNature: "outra_referencia",
      transactionType: "misto",
      configured: true,
      coverageNote: "Pesquisa nacional de conjuntos p\xFAblicos conforme o munic\xEDpio informado.",
      requiresContract: false,
      envVarsRequired: [],
      limitations: "A disponibilidade depende dos dados efetivamente publicados pelos \xF3rg\xE3os respons\xE1veis.",
      usageTerms: "Portal oficial do Governo Federal; verificar a licen\xE7a de cada conjunto."
    }
  ];
}
async function executeMarketSearch(initialCriteria) {
  const searchId = `msq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const executedAtIso = (/* @__PURE__ */ new Date()).toISOString();
  const warnings = [];
  const adjustmentsApplied = [];
  const providersQueried = [];
  const rawCollected = [];
  const radiusPlan = computeProgressiveRadiusPlan(
    initialCriteria.propertyCategory,
    initialCriteria.propertyType
  );
  const startingCriteria = {
    ...initialCriteria,
    radiusKm: initialCriteria.radiusKm || radiusPlan.initialKm
  };
  const tIbge = Date.now();
  try {
    const mun = await findIbgeMunicipality(startingCriteria.city, startingCriteria.state);
    if (mun) {
      providersQueried.push({
        providerId: "ibge_localidades",
        name: "IBGE Localidades (Territ\xF3rio Oficial)",
        kind: "estatistica_oficial",
        dataNature: "estatistica_agregada",
        status: "sucesso",
        returnedCount: 1,
        message: `Munic\xEDpio validado oficialmente: ${mun.nome}/${mun.uf} (c\xF3digo IBGE ${mun.id}).`,
        elapsedMs: Date.now() - tIbge
      });
    } else {
      providersQueried.push({
        providerId: "ibge_localidades",
        name: "IBGE Localidades (Territ\xF3rio Oficial)",
        kind: "estatistica_oficial",
        dataNature: "estatistica_agregada",
        status: "vazio",
        returnedCount: 0,
        message: `N\xE3o foi poss\xEDvel confirmar "${startingCriteria.city}/${startingCriteria.state}" na base IBGE neste momento.`,
        elapsedMs: Date.now() - tIbge
      });
    }
  } catch (err) {
    providersQueried.push({
      providerId: "ibge_localidades",
      name: "IBGE Localidades (Territ\xF3rio Oficial)",
      kind: "estatistica_oficial",
      dataNature: "estatistica_agregada",
      status: "erro",
      returnedCount: 0,
      message: err instanceof Error ? `Falha IBGE: ${err.message}` : "IBGE indispon\xEDvel.",
      elapsedMs: Date.now() - tIbge
    });
  }
  const catalogsToQuery = PUBLIC_CKAN_CATALOGS;
  await Promise.all(
    catalogsToQuery.map(async (cat) => {
      const t0 = Date.now();
      try {
        const res = await queryCkanCatalogDiscovery(cat, startingCriteria);
        providersQueried.push({
          providerId: cat.providerId,
          name: cat.name,
          kind: "catalogo_descoberta",
          dataNature: "outra_referencia",
          status: res.status,
          returnedCount: res.listings.length,
          message: res.message,
          elapsedMs: Date.now() - t0
        });
        rawCollected.push(...res.listings);
      } catch (err) {
        providersQueried.push({
          providerId: cat.providerId,
          name: cat.name,
          kind: "catalogo_descoberta",
          dataNature: "outra_referencia",
          status: "erro",
          returnedCount: 0,
          message: err instanceof Error ? `Cat\xE1logo indispon\xEDvel: ${err.message}` : "Falha tempor\xE1ria no cat\xE1logo.",
          elapsedMs: Date.now() - t0
        });
      }
    })
  );
  let normalized = deduplicateCandidates(
    rawCollected.map((r) => normalizeAndScoreCandidate(r, startingCriteria, searchId, executedAtIso))
  );
  let counts = summarizeCandidatesCounts(normalized);
  if (startingCriteria.allowControlledRelaxation && counts.valid < startingCriteria.minSamples) {
    const steps = buildRelaxationSteps(startingCriteria);
    if (steps.length > 0) {
      adjustmentsApplied.push(
        `Plano progressivo (${radiusPlan.rationale}): ${steps[0].adjustmentLabel}`
      );
    }
  }
  const errorCount = providersQueried.filter((p) => p.status === "erro").length;
  const successDataCount = providersQueried.filter(
    (p) => p.status === "sucesso" && p.providerId !== "ibge_localidades"
  ).length;
  const realComparableCount = normalized.filter(
    (c) => (c.dataNature === "anuncio" || c.dataNature === "transacao") && c.totalPrice && c.area
  ).length;
  let lifecycleStatus;
  if (errorCount > 0 && successDataCount === 0 && counts.found === 0) {
    lifecycleStatus = "falha_temporaria";
  } else if (counts.found === 0) {
    lifecycleStatus = "sem_referencias";
  } else if (errorCount > 0 || realComparableCount === 0) {
    lifecycleStatus = "parcial";
  } else {
    lifecycleStatus = "concluida";
  }
  const coverageNote = realComparableCount > 0 ? `${realComparableCount} refer\xEAncia(s) transacional(is) individual(is) encontrada(s) e ${counts.found - realComparableCount} registro(s) de cat\xE1logo/base p\xFAblica.` : counts.found > 0 ? `Foram descobertas ${counts.found} refer\xEAncia(s) em cat\xE1logos p\xFAblicos oficiais, por\xE9m nenhum an\xFAncio/transa\xE7\xE3o individual pronto para c\xE1lculo. Complemente manualmente ou importe CSV/TSV.` : `Munic\xEDpio aceito nacionalmente (${startingCriteria.city}/${startingCriteria.state}), por\xE9m nenhuma fonte p\xFAblica gratuita retornou registros utiliz\xE1veis neste momento.`;
  warnings.push(
    "Pesquisa executada exclusivamente em fontes p\xFAblicas e gratuitas (zero APIs comerciais, zero scraping n\xE3o autorizado e zero dados fict\xEDcios)."
  );
  if (realComparableCount === 0) {
    warnings.push(
      "Nenhuma transa\xE7\xE3o/an\xFAncio individual gratuito foi obtido automaticamente para este munic\xEDpio. Registre amostras manuais ou importe CSV/TSV para fundamentar a avalia\xE7\xE3o."
    );
  }
  normalized.sort((a, b) => {
    const natureRank = (n) => n === "transacao" ? 0 : n === "anuncio" ? 1 : n === "estatistica_agregada" ? 2 : 3;
    const nDiff = natureRank(a.dataNature) - natureRank(b.dataNature);
    if (nDiff !== 0) return nDiff;
    return (b.comparabilityScore ?? 0) - (a.comparabilityScore ?? 0);
  });
  return {
    searchId,
    executedAtIso,
    criteriaUsed: startingCriteria,
    adjustmentsApplied,
    providersQueried,
    candidates: normalized,
    counts,
    warnings,
    lifecycleStatus,
    coverageNote,
    hasConfiguredCommercialProvider: false
  };
}
var DEFAULT_TIMEOUT_MS, USER_AGENT2, PUBLIC_CKAN_CATALOGS;
var init_marketResearch = __esm({
  "src/server/marketResearch.ts"() {
    init_dossierIntelligence();
    init_marketResearchEngine();
    init_geocodeService();
    DEFAULT_TIMEOUT_MS = 9e3;
    USER_AGENT2 = "BaseTecnica/1.0 (pesquisa-publica-gratuita)";
    PUBLIC_CKAN_CATALOGS = [
      {
        providerId: "dados_gov_br_ckan",
        name: "Portal Brasileiro de Dados Abertos",
        host: "dados.gov.br",
        portalBase: "https://dados.gov.br/dataset",
        packageSearchUrl: "https://dados.gov.br/api/3/action/package_search",
        scope: "nacional"
      }
    ];
  }
});

// src/server/ragEngine.ts
function computeCosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length === 0 || a.length !== b.length) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const va = a[i];
    const vb = b[i];
    if (!Number.isFinite(va) || !Number.isFinite(vb)) return 0;
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}
function tokenizePortuguese(text) {
  const stopWords = /* @__PURE__ */ new Set([
    "de",
    "do",
    "da",
    "dos",
    "das",
    "em",
    "no",
    "na",
    "nos",
    "nas",
    "para",
    "por",
    "com",
    "sem",
    "uma",
    "uns",
    "umas",
    "que",
    "como",
    "sobre",
    "entre",
    "este",
    "esta",
    "isso",
    "esse",
    "essa",
    "mais",
    "menos",
    "muito",
    "muita",
    "tambem",
    "qual",
    "quais",
    "sao"
  ]);
  return normalizeText(text).replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((tok) => tok.length >= 2 && !stopWords.has(tok));
}
function computeLexicalScore(queryTokens, recordText) {
  if (queryTokens.length === 0) return 0;
  const docNorm = normalizeText(recordText);
  const docTokens = tokenizePortuguese(recordText);
  if (docTokens.length === 0) return 0;
  const freq = /* @__PURE__ */ new Map();
  for (const tok of docTokens) {
    freq.set(tok, (freq.get(tok) ?? 0) + 1);
  }
  let matched = 0;
  let weighted = 0;
  for (const qt of queryTokens) {
    const count = freq.get(qt) ?? 0;
    if (count > 0) {
      matched++;
      weighted += 1 + Math.log(count);
    } else if (docNorm.includes(qt)) {
      matched += 0.5;
      weighted += 0.5;
    }
  }
  const coverage = matched / queryTokens.length;
  const density = weighted / (queryTokens.length * 1.5);
  return Math.min(1, Number((coverage * 0.7 + density * 0.3).toFixed(4)));
}
function buildRagTextForRecord(rec) {
  const parts = [
    rec.title,
    rec.sourceName,
    rec.propertyType ? `tipo ${rec.propertyType}` : "",
    rec.propertyCategory ? `categoria ${rec.propertyCategory}` : "",
    rec.neighborhood ? `bairro ${rec.neighborhood}` : "",
    rec.city ? `${rec.city}${rec.state ? `/${rec.state}` : ""}` : "",
    rec.area ? `area ${rec.area} m2` : "",
    rec.totalPrice ? `preco ${rec.totalPrice}` : "",
    rec.content
  ].filter(Boolean);
  return parts.join(" | ").slice(0, 1800);
}
async function embedTextsWithNvidia(params) {
  const model = params.model || DEFAULT_NVIDIA_EMBED_MODEL;
  const url = validateSafeOutboundHttpsUrl(params.endpointUrl || DEFAULT_NVIDIA_EMBED_URL);
  if (!url) throw new Error("Endpoint de embeddings NVIDIA bloqueado por valida\xE7\xE3o SSRF.");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? 12e3);
  try {
    const res = await fetch(url.toString(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${params.apiKey}`
      },
      body: JSON.stringify({
        model,
        input: params.texts.map((t) => t.slice(0, 2e3)),
        input_type: params.inputType,
        encoding_format: "float"
      }),
      redirect: "error",
      signal: controller.signal
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const items = Array.isArray(data?.data) ? data.data : [];
    const sorted = [...items].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
    const vectors = sorted.map((d) => Array.isArray(d.embedding) ? d.embedding : []);
    if (vectors.length !== params.texts.length) {
      throw new Error("Quantidade de embeddings divergente da entrada.");
    }
    return { model, vectors };
  } finally {
    clearTimeout(timer);
  }
}
async function rerankWithNvidia(params) {
  const model = params.model || DEFAULT_NVIDIA_RERANK_MODEL;
  const url = validateSafeOutboundHttpsUrl(params.endpointUrl || DEFAULT_NVIDIA_RERANK_URL);
  if (!url) throw new Error("Endpoint de rerank NVIDIA bloqueado por valida\xE7\xE3o SSRF.");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? 12e3);
  try {
    const res = await fetch(url.toString(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${params.apiKey}`
      },
      body: JSON.stringify({
        model,
        query: { text: params.query.slice(0, 1e3) },
        passages: params.passages.map((p) => ({ text: p.slice(0, 1800) }))
      }),
      redirect: "error",
      signal: controller.signal
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const scores = new Array(params.passages.length).fill(0);
    for (const item of data?.rankings ?? []) {
      if (typeof item.index === "number" && item.index >= 0 && item.index < scores.length) {
        const logit = typeof item.logit === "number" ? item.logit : 0;
        scores[item.index] = Number((1 / (1 + Math.exp(-logit))).toFixed(4));
      }
    }
    return { model, scores };
  } finally {
    clearTimeout(timer);
  }
}
async function retrieveGroundedEvidence(records, options) {
  const warnings = [];
  const topK = Math.max(1, Math.min(30, options.topK ?? 10));
  const totalConsidered = records.length;
  let filteredOutByComparability = 0;
  const eligible = [];
  for (const rec of records) {
    if (options.excludeDemo && rec.isDemo) {
      filteredOutByComparability++;
      continue;
    }
    if (options.pricedComparablesOnly) {
      const validNature = rec.sourceType === "market_sample" || rec.dataNature === "anuncio" || rec.dataNature === "transacao";
      const hasPriceAndArea = typeof rec.totalPrice === "number" && rec.totalPrice > 0 && typeof rec.area === "number" && rec.area > 0;
      if (!validNature || !hasPriceAndArea) {
        filteredOutByComparability++;
        continue;
      }
    }
    if (options.subjectCategory && options.subjectType && (rec.propertyCategory || rec.propertyType) && (rec.sourceType === "market_sample" || rec.sourceType === "research_candidate")) {
      const compat = isCompatiblePropertyCategory(
        options.subjectCategory,
        options.subjectType,
        rec.propertyCategory,
        rec.propertyType
      );
      if (!compat.compatible) {
        filteredOutByComparability++;
        continue;
      }
    }
    if (typeof options.maxDistanceKm === "number" && options.maxDistanceKm > 0 && typeof rec.distanceKm === "number" && rec.distanceKm > options.maxDistanceKm) {
      filteredOutByComparability++;
      continue;
    }
    eligible.push(rec);
  }
  if (eligible.length === 0) {
    return {
      mode: "lexical_spatial_fallback",
      totalConsidered,
      filteredOutByComparability,
      chunks: [],
      warnings: totalConsidered === 0 ? ["Nenhuma evid\xEAncia persistida dispon\xEDvel para esta consulta."] : ["Todos os registros foram descartados pelos filtros t\xE9cnicos de comparabilidade."]
    };
  }
  const queryTokens = tokenizePortuguese(
    [options.query, options.subjectNeighborhood, options.subjectCity, options.subjectType].filter(Boolean).join(" ")
  );
  const subjectCityNorm = normalizeText(options.subjectCity);
  const subjectNeighborhoodNorm = normalizeText(options.subjectNeighborhood);
  const chunkTexts = eligible.map((r) => buildRagTextForRecord(r));
  const apiKey = options.nvidiaApiKey ?? process.env.NVIDIA_API_KEY?.trim();
  const embedModelName = options.nvidiaEmbedModel ?? process.env.NVIDIA_EMBED_MODEL?.trim() ?? DEFAULT_NVIDIA_EMBED_MODEL;
  let vectorScores = null;
  let usedEmbeddingModel;
  const canTryEmbed = Boolean(options.embedFn || apiKey);
  if (canTryEmbed) {
    try {
      const embedder = options.embedFn ?? ((texts, inputType) => embedTextsWithNvidia({
        texts,
        inputType,
        apiKey,
        model: embedModelName,
        endpointUrl: options.nvidiaEmbedUrl ?? process.env.NVIDIA_EMBED_URL?.trim()
      }));
      const qRes = await embedder([options.query], "query");
      const queryVec = qRes.vectors[0];
      const missingIndices = [];
      const docVectors = eligible.map((rec, idx) => {
        if (Array.isArray(rec.embeddingVector) && rec.embeddingVector.length > 0 && (!rec.embeddingModel || rec.embeddingModel === qRes.model)) {
          return rec.embeddingVector;
        }
        missingIndices.push(idx);
        return void 0;
      });
      if (missingIndices.length > 0) {
        const missingTexts = missingIndices.map((idx) => chunkTexts[idx]);
        const dRes = await embedder(missingTexts, "passage");
        missingIndices.forEach((docIdx, k) => {
          docVectors[docIdx] = dRes.vectors[k];
        });
      }
      if (queryVec && queryVec.length > 0) {
        vectorScores = docVectors.map(
          (dv) => dv ? Math.max(0, Number(computeCosineSimilarity(queryVec, dv).toFixed(4))) : 0
        );
        usedEmbeddingModel = qRes.model;
      }
    } catch {
      warnings.push(
        "Servi\xE7o de embeddings vetoriais indispon\xEDvel; busca executada em modo h\xEDbrido lexical + espacial."
      );
    }
  }
  const scored = eligible.map((rec, idx) => {
    const lexicalScore = computeLexicalScore(queryTokens, chunkTexts[idx]);
    const vectorScore = vectorScores ? vectorScores[idx] : void 0;
    let geoBonus = 0;
    if (subjectCityNorm && normalizeText(rec.city) === subjectCityNorm) geoBonus += 0.1;
    if (subjectNeighborhoodNorm && normalizeText(rec.neighborhood) === subjectNeighborhoodNorm) {
      geoBonus += 0.08;
    }
    const compBonus = typeof rec.comparabilityScore === "number" ? Math.min(0.15, Math.max(0, rec.comparabilityScore / 100 * 0.15)) : 0;
    const priceBonus = typeof rec.totalPrice === "number" && rec.totalPrice > 0 && typeof rec.area === "number" && rec.area > 0 ? 0.05 : 0;
    const baseScore = vectorScore !== void 0 ? lexicalScore * 0.35 + vectorScore * 0.45 + geoBonus + compBonus + priceBonus : lexicalScore * 0.65 + geoBonus + compBonus + priceBonus;
    return {
      id: `${rec.sourceType}:${rec.id}`,
      sourceType: rec.sourceType,
      sourceId: rec.id,
      sourceName: rec.sourceName,
      title: rec.title,
      content: rec.content,
      dataNature: rec.dataNature,
      propertyCategory: rec.propertyCategory,
      propertyType: rec.propertyType,
      city: rec.city,
      state: rec.state,
      neighborhood: rec.neighborhood,
      totalPrice: rec.totalPrice,
      area: rec.area,
      unitPrice: rec.unitPrice ?? (rec.totalPrice && rec.area ? rec.totalPrice / rec.area : void 0),
      distanceKm: rec.distanceKm,
      listingUrl: rec.listingUrl,
      collectedAt: rec.collectedAt,
      isDemo: rec.isDemo,
      score: Number(Math.min(1, baseScore).toFixed(4)),
      lexicalScore,
      vectorScore,
      comparabilityScore: rec.comparabilityScore
    };
  });
  scored.sort((a, b) => b.score - a.score);
  const rerankPoolSize = Math.min(scored.length, Math.max(topK * 2, 12));
  const pool = scored.slice(0, rerankPoolSize);
  let usedRerankModel;
  const canTryRerank = Boolean(options.rerankFn || apiKey && usedEmbeddingModel);
  if (canTryRerank && pool.length > 1) {
    try {
      const reranker = options.rerankFn ?? ((query, passages2) => rerankWithNvidia({
        query,
        passages: passages2,
        apiKey,
        model: options.nvidiaRerankModel ?? process.env.NVIDIA_RERANK_MODEL?.trim() ?? DEFAULT_NVIDIA_RERANK_MODEL,
        endpointUrl: options.nvidiaRerankUrl ?? process.env.NVIDIA_RERANK_URL?.trim()
      }));
      const passages = pool.map((p) => `${p.title} | ${p.sourceName} | ${p.content}`);
      const rr = await reranker(options.query, passages);
      pool.forEach((item, idx) => {
        const rs = rr.scores[idx];
        if (typeof rs === "number" && Number.isFinite(rs)) {
          item.rerankScore = rs;
          item.score = Number((item.score * 0.4 + rs * 0.6).toFixed(4));
        }
      });
      pool.sort((a, b) => b.score - a.score);
      usedRerankModel = rr.model;
    } catch {
      warnings.push("Reranker neural indispon\xEDvel; mantendo ordena\xE7\xE3o h\xEDbrida.");
    }
  }
  return {
    mode: usedEmbeddingModel ? "nvidia_hybrid" : "lexical_spatial_fallback",
    embeddingModel: usedEmbeddingModel,
    rerankModel: usedRerankModel,
    totalConsidered,
    filteredOutByComparability,
    chunks: pool.slice(0, topK),
    warnings
  };
}
var DEFAULT_NVIDIA_EMBED_MODEL, DEFAULT_NVIDIA_RERANK_MODEL, DEFAULT_NVIDIA_EMBED_URL, DEFAULT_NVIDIA_RERANK_URL;
var init_ragEngine = __esm({
  "src/server/ragEngine.ts"() {
    init_marketResearchEngine();
    init_marketResearch();
    DEFAULT_NVIDIA_EMBED_MODEL = "nvidia/nemotron-3.5-embed-1b";
    DEFAULT_NVIDIA_RERANK_MODEL = "nvidia/nemotron-3.5-rerank-8b";
    DEFAULT_NVIDIA_EMBED_URL = "https://integrate.api.nvidia.com/v1/embeddings";
    DEFAULT_NVIDIA_RERANK_URL = "https://ai.api.nvidia.com/v1/retrieval/nvidia/nemotron-3.5-rerank-8b/reranking";
  }
});

// src/server/knowledgeStore.ts
function requireAdmin() {
  if (!isSupabaseAdminConfigured()) {
    throw new KnowledgeStoreUnavailable();
  }
  return getSupabaseAdminClient();
}
function rowToCamel2(row) {
  const mapped = {};
  for (const [key, value] of Object.entries(row)) {
    const camel = key.replace(/_([a-z])/g, (_match, letter) => letter.toUpperCase());
    mapped[camel] = value;
  }
  return mapped;
}
async function searchKnowledgeChunks(opts) {
  const db = requireAdmin();
  let query = db.from("knowledge_document_chunks").select(
    `*,
      document:knowledge_documents(id, titulo, instituicao, versao, tipo_documental, url_original, sha256, status_processamento, condicoes_uso, indexado_em)`
  );
  if (opts.sourceId) query = query.eq("document_id", opts.sourceId);
  if (opts.tema) query = query.filter("document:knowledge_documents.assunto_tecnico", "cs", `{${opts.tema}}`);
  if (opts.metodo) {
    query = query.filter("document:knowledge_documents.metodo_avaliacao", "cs", `{${opts.metodo}}`);
  }
  if (opts.tipoDocumental) {
    query = query.eq("document:knowledge_documents.tipo_documental", opts.tipoDocumental);
  }
  if (opts.instituicao) {
    query = query.ilike("document:knowledge_documents.instituicao", `%${opts.instituicao}%`);
  }
  query = query.order("criado_em", { ascending: false });
  if (opts.limit && Number.isFinite(opts.limit) && opts.limit > 0) {
    query = query.limit(Math.min(5e3, Math.floor(opts.limit)));
  }
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => {
    const mapped = rowToCamel2(
      row
    );
    return {
      ...mapped,
      document: mapped.document ? mapped.document : {}
    };
  });
}
var KnowledgeStoreUnavailable;
var init_knowledgeStore = __esm({
  "src/server/knowledgeStore.ts"() {
    init_supabaseAdmin();
    KnowledgeStoreUnavailable = class extends Error {
      constructor(message = "Supabase Admin n\xE3o configurado para a Biblioteca Documental.") {
        super(message);
        this.name = "KnowledgeStoreUnavailable";
      }
    };
  }
});

// src/server/knowledgeRetrieval.ts
function recordFromChunk(chunk) {
  const secao = chunk.secao ? ` | Se\xE7\xE3o: ${chunk.secao}` : "";
  const pagina = chunk.pagina ? ` | P\xE1gina: ${chunk.pagina}` : "";
  return {
    id: chunk.id,
    sourceType: "knowledge_document",
    sourceName: chunk.document.instituicao || "Acervo t\xE9cnico LaudoImob",
    title: chunk.document.titulo,
    content: [
      chunk.document.titulo,
      secao,
      pagina,
      chunk.conteudo.slice(0, 1800)
    ].filter(Boolean).join(" | "),
    dataNature: void 0,
    propertyCategory: void 0,
    propertyType: void 0,
    isDemo: false
  };
}
async function searchKnowledge(input) {
  const topK = Math.max(1, Math.min(30, input.topK ?? 10));
  const chunks = await searchKnowledgeChunks({
    tema: input.tema,
    metodo: input.metodo,
    tipoDocumental: input.tipoDocumental,
    instituicao: input.instituicao,
    sourceId: input.sourceId,
    status: "indexado",
    limit: 2e3
  });
  if (chunks.length === 0) {
    return {
      chunks: [],
      mode: "vazio",
      totalConsidered: 0,
      warnings: ["Nenhum trecho indexado encontrado para os filtros informados."]
    };
  }
  const byId = /* @__PURE__ */ new Map();
  const records = [];
  for (const chunk of chunks) {
    byId.set("knowledge_document:" + chunk.id, chunk);
    records.push(recordFromChunk(chunk));
  }
  const rag = await retrieveGroundedEvidence(records, {
    query: input.query,
    topK,
    excludeDemo: true
  });
  const results = [];
  for (const chunk of rag.chunks) {
    const base = byId.get(chunk.id);
    if (!base) continue;
    const doc = base.document;
    const docStatus = doc.status_processamento ?? doc.statusProcessamento ?? "";
    if (!["indexado", "baixado", "processado"].includes(docStatus)) continue;
    results.push({
      id: base.id,
      documentId: String(doc.id ?? ""),
      documentTitulo: String(doc.titulo ?? ""),
      instituicao: doc.instituicao ?? void 0,
      versao: doc.versao ?? void 0,
      tipoDocumental: doc.tipo_documental ?? "outro",
      urlOriginal: String(doc.url_original ?? ""),
      pagina: base.pagina ?? void 0,
      secao: base.secao ?? void 0,
      subsecao: base.subsecao ?? void 0,
      conteudo: chunk.content,
      score: chunk.score,
      lexicalScore: chunk.lexicalScore,
      vectorScore: chunk.vectorScore,
      fonte: chunk.sourceName,
      metadados: {
        sha256: doc.sha256 ?? void 0,
        condicoesUso: doc.condicoes_uso ?? void 0,
        ordem: base.ordem,
        ...base.metadados
      }
    });
  }
  return {
    chunks: results,
    mode: rag.mode,
    totalConsidered: rag.totalConsidered,
    embeddingModel: rag.embeddingModel,
    rerankModel: rag.rerankModel,
    warnings: rag.warnings
  };
}
var init_knowledgeRetrieval = __esm({
  "src/server/knowledgeRetrieval.ts"() {
    init_ragEngine();
    init_knowledgeStore();
  }
});

// server.ts
import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

// src/server/aiSecurity.ts
init_supabaseAdmin();
var VALID_ROLES = /* @__PURE__ */ new Set([
  "owner",
  "admin",
  "gestor",
  "revisor",
  "profissional",
  "avaliador",
  "perito",
  "colaborador",
  "consulta"
]);
var VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
function getSupabaseServerConfigSummary() {
  return getSupabasePublicConfigSummary();
}
function isValidEntityId(value) {
  return typeof value === "string" && VALID_ID_REGEX.test(value);
}
function extractBearerToken(authorizationHeader) {
  if (!authorizationHeader || typeof authorizationHeader !== "string") return null;
  const match = /^Bearer\s+(.+)$/i.exec(authorizationHeader.trim());
  if (!match) return null;
  const token = match[1].trim();
  return token.length > 0 && token.length <= 8192 ? token : null;
}
async function defaultVerifySupabaseToken(accessToken) {
  const verified = await verifySupabaseAccessToken(accessToken);
  return {
    uid: verified.uid,
    email: verified.email ?? "",
    emailVerified: verified.emailVerified,
    idToken: accessToken
  };
}
async function defaultFetchActiveMemberRole(params) {
  const result = await fetchActiveMemberRole({
    orgId: params.orgId,
    uid: params.uid,
    accessToken: params.idToken
  });
  if (result.error) {
    return {
      ok: false,
      status: 502,
      error: "N\xE3o foi poss\xEDvel validar o v\xEDnculo com a organiza\xE7\xE3o no momento."
    };
  }
  if (!result.exists) {
    return {
      ok: false,
      status: 403,
      error: "Acesso negado: usu\xE1rio sem v\xEDnculo ativo com esta organiza\xE7\xE3o."
    };
  }
  if (!result.active) {
    return {
      ok: false,
      status: 403,
      error: "Acesso negado: v\xEDnculo do usu\xE1rio com a organiza\xE7\xE3o est\xE1 suspenso ou inativo."
    };
  }
  if (!result.role || !VALID_ROLES.has(result.role)) {
    return {
      ok: false,
      status: 403,
      error: "Acesso negado: papel do usu\xE1rio n\xE3o autorizado."
    };
  }
  return { ok: true, role: result.role };
}
function createSlidingWindowRateLimiter(options) {
  const hits = /* @__PURE__ */ new Map();
  let lastCleanup = 0;
  return {
    check(key, now = Date.now()) {
      const windowStart = now - options.windowMs;
      if (now - lastCleanup > options.windowMs) {
        for (const [entryKey, timestamps] of hits.entries()) {
          const active = timestamps.filter((ts) => ts > windowStart);
          if (active.length === 0) {
            hits.delete(entryKey);
          } else {
            hits.set(entryKey, active);
          }
        }
        lastCleanup = now;
      }
      const existing = hits.get(key) ?? [];
      const recent = existing.filter((ts) => ts > windowStart);
      if (recent.length >= options.maxRequests) {
        const oldestInWindow = recent[0] ?? now;
        const retryAfterMs = Math.max(1e3, oldestInWindow + options.windowMs - now);
        hits.set(key, recent);
        return {
          allowed: false,
          retryAfterSeconds: Math.ceil(retryAfterMs / 1e3)
        };
      }
      recent.push(now);
      hits.set(key, recent);
      return { allowed: true, retryAfterSeconds: 0 };
    }
  };
}
function createAiAuthMiddleware(options) {
  const verifyToken = options.verifyToken ?? defaultVerifySupabaseToken;
  const lookupMember = options.lookupMember ?? defaultFetchActiveMemberRole;
  const allowedRoleSet = new Set(options.allowedRoles);
  const requireVerifiedEmail = options.requireVerifiedEmail ?? true;
  return async (req, res, next) => {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      res.status(401).json({ error: "Autentica\xE7\xE3o obrigat\xF3ria. Fa\xE7a login para usar este recurso." });
      return;
    }
    let caller;
    try {
      caller = await verifyToken(token);
    } catch {
      res.status(401).json({ error: "Token de autentica\xE7\xE3o inv\xE1lido ou expirado." });
      return;
    }
    if (requireVerifiedEmail && !caller.emailVerified) {
      res.status(403).json({ error: "E-mail n\xE3o verificado. Confirme sua conta antes de continuar." });
      return;
    }
    const rateKey = caller.uid || req.ip || "anonymous";
    const rate = options.limiter.check(rateKey);
    if (!rate.allowed) {
      res.setHeader("Retry-After", String(rate.retryAfterSeconds));
      res.status(429).json({
        error: `Limite de requisi\xE7\xF5es excedido. Tente novamente em ${rate.retryAfterSeconds}s.`
      });
      return;
    }
    const body = req.body;
    const rawOrgId = body && typeof body === "object" ? body.orgId : void 0;
    const headerOrgId = req.headers["x-org-id"];
    const queryOrgId = req.query && typeof req.query === "object" ? req.query.orgId : void 0;
    const candidateOrgId = rawOrgId ?? (typeof headerOrgId === "string" ? headerOrgId : void 0) ?? (typeof queryOrgId === "string" ? queryOrgId : void 0);
    if (!isValidEntityId(candidateOrgId)) {
      res.status(400).json({ error: "Organiza\xE7\xE3o ativa inv\xE1lida ou n\xE3o informada." });
      return;
    }
    const membership = await lookupMember({
      orgId: candidateOrgId,
      uid: caller.uid,
      idToken: caller.idToken
    });
    if (!membership.ok) {
      res.status(membership.status).json({ error: membership.error });
      return;
    }
    if (!allowedRoleSet.has(membership.role)) {
      res.status(403).json({
        error: "Seu papel na organiza\xE7\xE3o n\xE3o possui permiss\xE3o para executar esta opera\xE7\xE3o de IA."
      });
      return;
    }
    const authContext = {
      uid: caller.uid,
      email: caller.email,
      orgId: candidateOrgId,
      role: membership.role
    };
    res.locals.aiAuth = authContext;
    next();
  };
}
function createSupabaseUserAuthMiddleware(options) {
  const verifyToken = options.verifyToken ?? defaultVerifySupabaseToken;
  const lookupMember = options.lookupMember ?? defaultFetchActiveMemberRole;
  return async (req, res, next) => {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      res.status(401).json({ error: "Autentica\xE7\xE3o obrigat\xF3ria. Fa\xE7a login para usar o assistente." });
      return;
    }
    let caller;
    try {
      caller = await verifyToken(token);
    } catch {
      res.status(401).json({ error: "Sess\xE3o inv\xE1lida ou expirada. Fa\xE7a login novamente." });
      return;
    }
    const rateKey = caller.uid || req.ip || "anonymous";
    const rate = options.limiter.check(rateKey);
    if (!rate.allowed) {
      res.setHeader("Retry-After", String(rate.retryAfterSeconds));
      res.status(429).json({
        error: `Limite de requisi\xE7\xF5es excedido. Tente novamente em ${rate.retryAfterSeconds}s.`
      });
      return;
    }
    const body = req.body;
    const rawOrgId = body && typeof body === "object" ? body.orgId : void 0;
    if (rawOrgId === void 0 || rawOrgId === null || rawOrgId === "") {
      const ctx2 = {
        uid: caller.uid,
        email: caller.email,
        mode: "pre_org"
      };
      res.locals.verifiedUser = ctx2;
      next();
      return;
    }
    if (!isValidEntityId(rawOrgId)) {
      res.status(400).json({ error: "Identificador de organiza\xE7\xE3o inv\xE1lido." });
      return;
    }
    const membership = await lookupMember({
      orgId: rawOrgId,
      uid: caller.uid,
      idToken: caller.idToken
    });
    if (!membership.ok) {
      res.status(membership.status).json({ error: membership.error });
      return;
    }
    const ctx = {
      uid: caller.uid,
      email: caller.email,
      orgId: rawOrgId,
      role: membership.role,
      mode: "org_verified"
    };
    res.locals.verifiedUser = ctx;
    next();
  };
}

// src/server/aiRouter.ts
init_marketResearch();
import { GoogleGenAI } from "@google/genai";
var DEFAULT_NVIDIA_BASE_URL = "https://integrate.api.nvidia.com/v1";
var DEFAULT_NVIDIA_PRIMARY_MODEL = "nvidia/nemotron-3.5-super-vl-120b-a12b";
var DEFAULT_NVIDIA_FAST_MODEL = "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning";
var DEFAULT_GEMINI_MODEL = "gemini-helium";
var DEFAULT_TIMEOUT_MS2 = 25e3;
function getAiRouterConfig(env2 = process.env) {
  return {
    nvidiaApiKey: env2.NVIDIA_API_KEY?.trim() || void 0,
    nvidiaBaseUrl: (env2.NVIDIA_BASE_URL?.trim() || DEFAULT_NVIDIA_BASE_URL).replace(/\/+$/, ""),
    nvidiaPrimaryModel: env2.NVIDIA_PRIMARY_MODEL?.trim() || DEFAULT_NVIDIA_PRIMARY_MODEL,
    nvidiaFastModel: env2.NVIDIA_FAST_FALLBACK_MODEL?.trim() || DEFAULT_NVIDIA_FAST_MODEL,
    geminiApiKey: env2.GEMINI_API_KEY?.trim() || void 0,
    geminiModel: env2.GEMINI_FALLBACK_MODEL?.trim() || DEFAULT_GEMINI_MODEL,
    customBaseUrl: env2.CUSTOM_AI_BASE_URL?.trim()?.replace(/\/+$/, "") || void 0,
    customApiKey: env2.CUSTOM_AI_API_KEY?.trim() || void 0,
    customModel: env2.CUSTOM_AI_MODEL?.trim() || void 0,
    timeoutMs: Math.max(2e3, Math.min(9e4, Number(env2.AI_ROUTER_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS2))
  };
}
function safeHost(urlStr) {
  if (!urlStr) return void 0;
  try {
    return new URL(urlStr).hostname;
  } catch {
    return void 0;
  }
}
function listAiProviderStatuses(config = getAiRouterConfig()) {
  const customValidUrl = config.customBaseUrl ? validateSafeOutboundHttpsUrl(config.customBaseUrl) : null;
  return [
    {
      providerId: "nvidia_nim_primary",
      label: "NVIDIA NIM \u2014 Nemotron Super VL",
      role: "principal",
      model: config.nvidiaPrimaryModel,
      configured: Boolean(config.nvidiaApiKey),
      endpointHost: safeHost(config.nvidiaBaseUrl),
      notes: "Modelo multimodal principal (texto, documentos e imagens) via NVIDIA NIM."
    },
    {
      providerId: "nvidia_nim_fast",
      label: "NVIDIA NIM \u2014 Nemotron Nano (r\xE1pido)",
      role: "fallback_rapido",
      model: config.nvidiaFastModel,
      configured: Boolean(config.nvidiaApiKey),
      endpointHost: safeHost(config.nvidiaBaseUrl),
      notes: "Fallback r\xE1pido acionado sequencialmente se o principal falhar tecnicamente."
    },
    {
      providerId: "gemini_secondary",
      label: "Gemini \u2014 Fallback secund\xE1rio",
      role: "fallback_secundario",
      model: config.geminiModel,
      configured: Boolean(config.geminiApiKey),
      endpointHost: "generativelanguage.googleapis.com",
      notes: "Segunda camada independente de provedor caso NVIDIA NIM n\xE3o responda ou retorne sa\xEDda inv\xE1lida."
    },
    {
      providerId: "custom_openai_compatible",
      label: "Endpoint compat\xEDvel OpenAI",
      role: "fallback_adicional",
      model: config.customModel || "nao_configurado",
      configured: Boolean(customValidUrl && config.customApiKey && config.customModel),
      endpointHost: customValidUrl?.hostname,
      notes: "Fallback adicional configur\xE1vel via CUSTOM_AI_BASE_URL, CUSTOM_AI_API_KEY e CUSTOM_AI_MODEL."
    }
  ];
}
var AiProviderError = class extends Error {
  constructor(reason, message, httpStatus) {
    super(message);
    this.name = "AiProviderError";
    this.reason = reason;
    this.httpStatus = httpStatus;
  }
};
function safeParseJsonObjectStrict(raw) {
  if (!raw || typeof raw !== "string") return null;
  let candidate = raw.trim();
  const fenceMatch = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(candidate);
  if (fenceMatch) {
    candidate = fenceMatch[1].trim();
  }
  try {
    const parsed = JSON.parse(candidate);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}
function extractNormalizedNumbers(text) {
  const values = [];
  const regex = /(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?/g;
  let match;
  while ((match = regex.exec(text)) !== null) {
    const intPart = match[1].replace(/\./g, "");
    const decPart = match[2] ? `.${match[2]}` : "";
    const num = Number(`${intPart}${decPart}`);
    if (Number.isFinite(num)) values.push(num);
  }
  const dotRegex = /\b\d+(?:\.\d{1,2})\b/g;
  while ((match = dotRegex.exec(text)) !== null) {
    const num = Number(match[0]);
    if (Number.isFinite(num)) values.push(num);
  }
  return values;
}
function validateGroundedResponse(outputText, options) {
  const issues = [];
  const sourceNorm = (options.authorizedSourceText || "").toLowerCase();
  if (options.rejectUnlistedCurrency) {
    const sourceNums = extractNormalizedNumbers(options.authorizedSourceText || "");
    const brlRegex = /R\$\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?/gi;
    let m;
    while ((m = brlRegex.exec(outputText)) !== null) {
      const intPart = m[1].replace(/\./g, "");
      const decPart = m[2] ? `.${m[2]}` : "";
      const val = Number(`${intPart}${decPart}`);
      if (!Number.isFinite(val) || val === 0) continue;
      const matchesSource = sourceNums.some((sn) => {
        if (sn === 0) return false;
        return Math.abs(sn - val) <= Math.max(1, Math.abs(sn) * 5e-3);
      });
      if (!matchesSource) {
        issues.push(`Valor monet\xE1rio n\xE3o respaldado pelas evid\xEAncias fornecidas: ${m[0].trim()}`);
      }
    }
  }
  if (options.allowedSampleCodes && options.allowedSampleCodes.length > 0) {
    const allowedSet = new Set(options.allowedSampleCodes.map((c) => c.trim().toUpperCase()));
    const codeRegex = /\b(?:AM|AMOSTRA)[-\s]?0*(\d{1,3})\b/gi;
    let m;
    while ((m = codeRegex.exec(outputText)) !== null) {
      const rawToken = m[0].replace(/\s+/g, "").toUpperCase();
      const numeric = m[1];
      const matchesAny = allowedSet.has(rawToken) || allowedSet.has(`A${numeric}`) || allowedSet.has(`AM-${numeric}`) || allowedSet.has(`AM-${numeric.padStart(2, "0")}`) || Array.from(allowedSet).some((code) => code.endsWith(numeric) && sourceNorm.includes(code.toLowerCase()));
      if (!matchesAny) {
        issues.push(`Refer\xEAncia a amostra inexistente nas evid\xEAncias: ${m[0].trim()}`);
      }
    }
  }
  return { valid: issues.length === 0, issues };
}
async function callOpenAiCompatibleChat(baseUrl, apiKey, model, input) {
  const endpoint = validateSafeOutboundHttpsUrl(`${baseUrl}/chat/completions`);
  if (!endpoint) {
    throw new AiProviderError("network_error", "URL do provedor de IA inv\xE1lida ou bloqueada por pol\xEDtica SSRF.");
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), input.timeoutMs);
  try {
    const bodyPayload = {
      model,
      messages: [
        { role: "system", content: input.systemInstruction },
        { role: "user", content: input.userPrompt }
      ],
      temperature: 0.1,
      max_tokens: 2048
    };
    if (input.expectJson) {
      bodyPayload.response_format = { type: "json_object" };
    }
    const res = await fetch(endpoint.toString(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify(bodyPayload),
      redirect: "error",
      signal: controller.signal
    });
    if (!res.ok) {
      throw new AiProviderError("http_error", `HTTP ${res.status} retornado pelo provedor.`, res.status);
    }
    let data;
    try {
      data = await res.json();
    } catch {
      throw new AiProviderError("invalid_json", "Resposta HTTP n\xE3o cont\xE9m JSON v\xE1lido.");
    }
    const rawContent = data?.choices?.[0]?.message?.content;
    const text = typeof rawContent === "string" ? rawContent.trim() : Array.isArray(rawContent) ? rawContent.map((part) => part && typeof part.text === "string" ? part.text : "").join("\n").trim() : "";
    if (!text) {
      throw new AiProviderError("empty_response", "Provedor retornou conte\xFAdo vazio.");
    }
    return { text };
  } catch (err) {
    if (err instanceof AiProviderError) throw err;
    if (err instanceof Error && err.name === "AbortError") {
      throw new AiProviderError("timeout", `Tempo limite excedido (${input.timeoutMs}ms).`);
    }
    throw new AiProviderError("network_error", err instanceof Error ? err.message : "Erro de rede.");
  } finally {
    clearTimeout(timer);
  }
}
async function callGeminiFallback(apiKey, model, input) {
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } }
  });
  const timeoutPromise = new Promise((_resolve, reject) => {
    setTimeout(() => reject(new AiProviderError("timeout", `Tempo limite excedido (${input.timeoutMs}ms).`)), input.timeoutMs);
  });
  const callPromise = ai.interactions.create({
    model,
    system_instruction: input.systemInstruction,
    input: input.userPrompt,
    ...input.expectJson && input.jsonSchema ? {
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: input.jsonSchema
      }
    } : {},
    generation_config: { thinking_level: "low" },
    store: false
  });
  try {
    const interaction = await Promise.race([callPromise, timeoutPromise]);
    const text = interaction.output_text?.trim() || "";
    if (!text) {
      throw new AiProviderError("empty_response", "Gemini retornou conte\xFAdo vazio.");
    }
    return { text };
  } catch (err) {
    if (err instanceof AiProviderError) throw err;
    const msg = err instanceof Error ? err.message : "Erro desconhecido no provedor Gemini.";
    throw new AiProviderError("http_error", msg);
  }
}
var defaultAiModelExecutor = async (providerId, model, input, config) => {
  switch (providerId) {
    case "nvidia_nim_primary":
    case "nvidia_nim_fast":
      if (!config.nvidiaApiKey) {
        throw new AiProviderError("not_configured", "NVIDIA_API_KEY n\xE3o configurada.");
      }
      return callOpenAiCompatibleChat(config.nvidiaBaseUrl, config.nvidiaApiKey, model, input);
    case "gemini_secondary":
      if (!config.geminiApiKey) {
        throw new AiProviderError("not_configured", "GEMINI_API_KEY n\xE3o configurada.");
      }
      return callGeminiFallback(config.geminiApiKey, model, input);
    case "custom_openai_compatible":
      if (!config.customBaseUrl || !config.customApiKey || !config.customModel) {
        throw new AiProviderError("not_configured", "Provedor OpenAI-compat\xEDvel adicional n\xE3o configurado.");
      }
      return callOpenAiCompatibleChat(config.customBaseUrl, config.customApiKey, model, input);
  }
};
var DEFAULT_PROVIDER_ORDER = [
  "nvidia_nim_primary",
  "nvidia_nim_fast",
  "gemini_secondary",
  "custom_openai_compatible"
];
function resolveModelForProvider(providerId, config) {
  switch (providerId) {
    case "nvidia_nim_primary":
      return config.nvidiaPrimaryModel;
    case "nvidia_nim_fast":
      return config.nvidiaFastModel;
    case "gemini_secondary":
      return config.geminiModel;
    case "custom_openai_compatible":
      return config.customModel || "nao_configurado";
  }
}
function isProviderConfigured(providerId, config) {
  switch (providerId) {
    case "nvidia_nim_primary":
    case "nvidia_nim_fast":
      return Boolean(config.nvidiaApiKey);
    case "gemini_secondary":
      return Boolean(config.geminiApiKey);
    case "custom_openai_compatible":
      return Boolean(
        config.customBaseUrl && validateSafeOutboundHttpsUrl(config.customBaseUrl) && config.customApiKey && config.customModel
      );
  }
}
async function runAiModelRouter(request, options) {
  const config = options?.config ?? getAiRouterConfig();
  const executor = options?.executor ?? defaultAiModelExecutor;
  const order = request.providerOrder ?? DEFAULT_PROVIDER_ORDER;
  if (request.requireEvidence && request.evidenceCount <= 0) {
    return {
      status: "insufficient_evidence",
      usedFallback: false,
      attempts: [],
      validationIssues: ["Nenhuma evid\xEAncia persistida foi encontrada para fundamentar esta an\xE1lise."],
      errorMessage: "Evid\xEAncias insuficientes no banco de dados. Execute uma nova pesquisa de mercado ou registre documentos antes de acionar a IA."
    };
  }
  const attempts = [];
  const allValidationIssues = [];
  let executedAttemptCount = 0;
  for (let i = 0; i < order.length; i++) {
    const providerId = order[i];
    const model = resolveModelForProvider(providerId, config);
    if (!isProviderConfigured(providerId, config)) {
      attempts.push({
        providerId,
        model,
        order: i + 1,
        status: "skipped",
        failureReason: "not_configured",
        elapsedMs: 0,
        detail: "Credenciais n\xE3o configuradas neste ambiente."
      });
      continue;
    }
    executedAttemptCount++;
    const t0 = Date.now();
    try {
      const response = await executor(
        providerId,
        model,
        {
          systemInstruction: request.systemInstruction,
          userPrompt: request.userPrompt,
          expectJson: request.expectJson,
          jsonSchema: request.jsonSchema,
          timeoutMs: config.timeoutMs
        },
        config
      );
      const text = (response?.text ?? "").trim();
      if (!text) {
        attempts.push({
          providerId,
          model,
          order: i + 1,
          status: "failed",
          failureReason: "empty_response",
          elapsedMs: Date.now() - t0,
          detail: "Resposta vazia."
        });
        continue;
      }
      let parsedJson;
      if (request.expectJson) {
        const parsed = safeParseJsonObjectStrict(text);
        if (!parsed) {
          attempts.push({
            providerId,
            model,
            order: i + 1,
            status: "failed",
            failureReason: "invalid_json",
            elapsedMs: Date.now() - t0,
            detail: "Sa\xEDda n\xE3o \xE9 um objeto JSON v\xE1lido."
          });
          continue;
        }
        if (request.requiredJsonFields && request.requiredJsonFields.length > 0) {
          const missing = request.requiredJsonFields.filter(
            (field) => !(field in parsed) || parsed[field] === void 0 || parsed[field] === null
          );
          if (missing.length > 0) {
            attempts.push({
              providerId,
              model,
              order: i + 1,
              status: "failed",
              failureReason: "missing_required_fields",
              elapsedMs: Date.now() - t0,
              detail: `Campos obrigat\xF3rios ausentes: ${missing.join(", ")}`
            });
            continue;
          }
        }
        parsedJson = parsed;
      }
      if (request.groundingValidation) {
        const grounding = validateGroundedResponse(text, request.groundingValidation);
        if (!grounding.valid) {
          allValidationIssues.push(...grounding.issues);
          attempts.push({
            providerId,
            model,
            order: i + 1,
            status: "failed",
            failureReason: "validation_failed",
            elapsedMs: Date.now() - t0,
            detail: grounding.issues.slice(0, 2).join(" | ").slice(0, 240)
          });
          continue;
        }
      }
      if (request.customValidator) {
        const custom = request.customValidator(text, parsedJson ?? null);
        if (!custom.valid) {
          allValidationIssues.push(...custom.issues);
          attempts.push({
            providerId,
            model,
            order: i + 1,
            status: "failed",
            failureReason: "validation_failed",
            elapsedMs: Date.now() - t0,
            detail: custom.issues.slice(0, 2).join(" | ").slice(0, 240)
          });
          continue;
        }
      }
      attempts.push({
        providerId,
        model,
        order: i + 1,
        status: "success",
        elapsedMs: Date.now() - t0
      });
      return {
        status: "success",
        text,
        parsedJson,
        selectedProviderId: providerId,
        selectedModel: model,
        usedFallback: i > 0,
        attempts,
        validationIssues: []
      };
    } catch (err) {
      const failureReason = err instanceof AiProviderError ? err.reason : "network_error";
      const httpStatus = err instanceof AiProviderError ? err.httpStatus : void 0;
      const detail = err instanceof Error ? err.message.slice(0, 220) : "Falha t\xE9cnica desconhecida.";
      attempts.push({
        providerId,
        model,
        order: i + 1,
        status: "failed",
        failureReason,
        httpStatus,
        elapsedMs: Date.now() - t0,
        detail
      });
    }
  }
  return {
    status: "all_models_failed",
    usedFallback: executedAttemptCount > 1,
    attempts,
    validationIssues: Array.from(new Set(allValidationIssues)).slice(0, 20),
    errorMessage: executedAttemptCount === 0 ? "Nenhum provedor de IA est\xE1 configurado neste ambiente. Os dados da pesquisa e do trabalho permanecem preservados." : "Todos os modelos configurados falharam ou foram rejeitados na valida\xE7\xE3o. Os dados da pesquisa permanecem preservados."
  };
}

// server.ts
init_ragEngine();
init_geocodeService();

// src/server/nationalMarketResearch.ts
init_marketResearchEngine();
init_marketResearch();

// src/server/nationalMarketCollectors.ts
init_marketResearchEngine();
init_marketResearch();

// src/server/portalCollectors.ts
import { chromium } from "playwright";
var UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
var NAV_TIMEOUT = 6e4;
var SETTLE_MS = 2e3;
var MAX_LISTINGS_PER_PORTAL = 8;
var MAX_IMAGES_PER_LISTING = 40;
function nowIso() {
  return (/* @__PURE__ */ new Date()).toISOString();
}
function parseBrNumber(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value > 0 ? value : void 0;
  if (typeof value !== "string") return void 0;
  let s = value.replace(/[^\d,.-]/g, "").trim();
  if (!s) return void 0;
  if (s.includes(",") && s.includes(".")) {
    s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (s.includes(",")) {
    s = s.replace(",", ".");
  }
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : void 0;
}
function clean(s) {
  return typeof s === "string" ? s.replace(/\s+/g, " ").trim() : "";
}
function extractIdFromUrl(url) {
  const m = url.match(/(\d{5,})/);
  return m ? m[1] : void 0;
}
async function launchBrowser() {
  return chromium.launch({ headless: true, args: ["--no-sandbox", "--disable-setuid-sandbox"] });
}
async function newPage(browser) {
  const context = await browser.newContext({
    userAgent: UA,
    viewport: { width: 1366, height: 768 },
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo"
  });
  const page = await context.newPage();
  return { context, page };
}
async function gotoSafe(page, url) {
  try {
    const res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: NAV_TIMEOUT });
    await page.waitForTimeout(SETTLE_MS);
    return { ok: true, status: res ? res.status() : void 0 };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
function extractJsonLd(html) {
  const out = [];
  const scripts = html.match(/<script[^>]+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi) || [];
  for (const script of scripts) {
    const raw = script.replace(/^.*?>/s, "").replace(/<\/script>$/i, "").trim();
    try {
      const value = JSON.parse(raw);
      const walk = (node) => {
        if (!node || typeof node !== "object") return;
        if (Array.isArray(node)) {
          node.forEach(walk);
          return;
        }
        out.push(node);
        if (node["@graph"]) walk(node["@graph"]);
        if (node.itemListElement) walk(node.itemListElement);
        if (node.mainEntity) walk(node.mainEntity);
        if (node.item) walk(node.item);
        if (node.about) walk(node.about);
        if (node.offers) walk(node.offers);
      };
      walk(value);
    } catch {
    }
  }
  return out;
}
function extractOg(html) {
  const out = {};
  const matches = html.matchAll(/<meta[^>]+property=["'](og:[a-z:]+)["'][^>]+content=["']([^"']*)["']/gi);
  for (const m of matches) out[m[1]] = m[2];
  return out;
}
function extractImageUrls(html) {
  const urls = [];
  const seen = /* @__PURE__ */ new Set();
  const add = (u) => {
    if (!u || !u.startsWith("http")) return;
    if (seen.has(u)) return;
    seen.add(u);
    urls.push(u);
  };
  for (const m of html.matchAll(/<img[^>]+(?:src|data-src|data-original)=["']([^"']+)["']/gi)) add(m[1]);
  for (const m of html.matchAll(/srcset=["']([^"']*)["']/gi)) {
    for (const part of m[1].split(",")) {
      const u = part.trim().split(/\s+/)[0];
      add(u);
    }
  }
  for (const m of html.matchAll(/<a[^>]+href=["']([^"']+\.(?:jpg|jpeg|png|webp))["']/gi)) add(m[1]);
  return urls;
}
function quintoAndarSearchUrl(city, uf, transacao) {
  const c = city.toLowerCase().replace(/ /g, "-");
  const u = uf.toLowerCase();
  const action = transacao === "venda" ? "comprar" : "alugar";
  return `https://www.quintoandar.com.br/${action}/imovel/${c}-${u}-brasil/apartamento`;
}
async function collectQuintoAndar(browser, cities, transacao) {
  const listings = [];
  const started = Date.now();
  let inspectedCities = 0;
  let errors = [];
  for (const city of cities) {
    if (listings.length >= MAX_LISTINGS_PER_PORTAL) break;
    inspectedCities++;
    const { context, page } = await newPage(browser);
    try {
      const url = quintoAndarSearchUrl(city.city, city.state, transacao);
      const g = await gotoSafe(page, url);
      if (!g.ok) {
        errors.push(`${city.city}/${city.state}: ${g.error}`);
        continue;
      }
      if (g.status && g.status >= 400) {
        errors.push(`${city.city}/${city.state}: HTTP ${g.status}`);
        continue;
      }
      const individual = await page.evaluate(() => {
        const links = Array.from(document.querySelectorAll("a[href]"));
        return links.map((a) => ({ href: a.href, text: (a.innerText || "").replace(/\s+/g, " ").trim() })).filter(
          (l) => l.href.startsWith("http") && /\/((imovel|classificado)\/\d{5,})/.test(l.href) && !/(login|cadastro|anuncie|minha conta|privacidade|termos|simulador|precificador|blog)/i.test(l.href + l.text)
        );
      });
      const seen = /* @__PURE__ */ new Set();
      for (const l of individual) {
        if (listings.length >= MAX_LISTINGS_PER_PORTAL) break;
        if (seen.has(l.href)) continue;
        seen.add(l.href);
        try {
          await page.goto(l.href, { waitUntil: "domcontentloaded", timeout: NAV_TIMEOUT });
          await page.waitForTimeout(SETTLE_MS);
          const listing = await extractQuintoAndarListing(page, l.href, city, transacao);
          if (listing) listings.push(listing);
        } catch (e) {
          errors.push(`an\xFAncio ${l.href}: ${e instanceof Error ? e.message : String(e)}`);
        }
      }
    } catch (e) {
      errors.push(`${city.city}/${city.state}: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      await context.close().catch(() => {
      });
    }
  }
  const result = {
    providerId: "quintoandar",
    name: "QuintoAndar",
    kind: "dados_abertos_publicos",
    dataNature: "anuncio",
    status: listings.length ? "sucesso" : errors.length ? "erro" : "vazio",
    returnedCount: listings.length,
    message: `${inspectedCities} cidade(s) consultada(s), ${listings.length} an\xFAncio(s) individual(is) coletado(s). ${errors.length ? errors.join("; ") : ""}`.slice(0, 700),
    elapsedMs: Date.now() - started
  };
  return { listings, result };
}
async function extractQuintoAndarListing(page, url, city, transacao) {
  const title = await page.title().catch(() => "");
  const html = await page.content().catch(() => "");
  const jsonLd = extractJsonLd(html);
  const og = extractOg(html);
  const realEstate = jsonLd.find((o) => o["@type"] === "RealEstateListing") || {};
  const about = realEstate.about || {};
  const offers = realEstate.offers || {};
  const price = parseBrNumber(offers.price ?? offers.lowPrice ?? og["og:price:amount"]);
  const area = parseBrNumber(about.floorSize?.value ?? about.floorSize);
  const bedrooms = typeof about.numberOfRooms === "number" ? about.numberOfRooms : parseBrNumber(about.numberOfRooms);
  const bathrooms = typeof about.numberOfFullBathrooms === "number" ? about.numberOfFullBathrooms : parseBrNumber(about.numberOfFullBathrooms);
  const addressObj = about.address || {};
  const street = clean(addressObj.streetAddress);
  const locality = clean(addressObj.addressLocality) || city.city;
  const region = clean(addressObj.addressRegion) || city.state;
  const geo = about.geo || {};
  const latitude = typeof geo.latitude === "number" ? geo.latitude : parseBrNumber(geo.latitude);
  const longitude = typeof geo.longitude === "number" ? geo.longitude : parseBrNumber(geo.longitude);
  if (!price || !area) return null;
  const jsonLdImages = Array.isArray(realEstate.image) ? realEstate.image : realEstate.image ? [realEstate.image] : [];
  const ogImage = og["og:image"] ? [og["og:image"]] : [];
  const domImages = extractImageUrls(html);
  const allImages = [...jsonLdImages, ...ogImage, ...domImages];
  const images = [];
  const seenImg = /* @__PURE__ */ new Set();
  let position = 0;
  for (const src of allImages) {
    if (images.length >= MAX_IMAGES_PER_LISTING) break;
    if (seenImg.has(src)) continue;
    seenImg.add(src);
    images.push({
      url: src,
      highResUrl: src,
      position: position++,
      isMain: position === 0,
      portal: "quintoandar",
      listingUrl: url,
      collectedAtIso: nowIso(),
      width: void 0,
      height: void 0,
      alt: void 0,
      caption: void 0
    });
  }
  return {
    providerId: "quintoandar",
    sourceName: "QuintoAndar",
    externalId: extractIdFromUrl(url),
    listingUrl: url,
    title: clean(title) || clean(realEstate.name) || `Im\xF3vel \xE0 ${transacao} \u2014 ${locality}/${region}`,
    description: clean(realEstate.description ?? og["og:description"]),
    propertyCategory: "urbano",
    propertyType: "Apartamento",
    transactionType: "oferta",
    dataNature: "anuncio",
    usageTerms: "Dados p\xFAblicos exibidos na p\xE1gina do an\xFAncio (QuintoAndar); consultar termos e atribuir a fonte.",
    confidenceLevel: "media",
    limitations: "Pre\xE7o anunciado, n\xE3o pre\xE7o efetivamente negociado. Extra\xEDdo de metadados estruturados (JSON-LD) da p\xE1gina.",
    totalPrice: price,
    area,
    address: street || void 0,
    neighborhood: void 0,
    city: locality,
    state: region,
    latitude,
    longitude,
    bedrooms,
    bathrooms,
    parkingSpaces: void 0,
    standard: void 0,
    conservation: void 0,
    publishedAt: void 0,
    images
  };
}
function chavesSearchUrl(city, uf, transacao) {
  const c = city.toLowerCase().replace(/ /g, "-");
  const u = uf.toLowerCase();
  const action = transacao === "venda" ? "a-venda" : "para-alugar";
  return `https://www.chavesnamao.com.br/apartamentos-${action}/${u}-${c}/`;
}
async function collectChavesNaMao(browser, cities, transacao) {
  const listings = [];
  const started = Date.now();
  let inspectedCities = 0;
  let errors = [];
  for (const city of cities) {
    if (listings.length >= MAX_LISTINGS_PER_PORTAL) break;
    inspectedCities++;
    const { context, page } = await newPage(browser);
    try {
      const url = chavesSearchUrl(city.city, city.state, transacao);
      const g = await gotoSafe(page, url);
      if (!g.ok) {
        errors.push(`${city.city}/${city.state}: ${g.error}`);
        continue;
      }
      if (g.status && g.status >= 400) {
        errors.push(`${city.city}/${city.state}: HTTP ${g.status}`);
        continue;
      }
      const individual = await page.evaluate(() => {
        const links = Array.from(document.querySelectorAll("a[href]"));
        return links.map((a) => ({ href: a.href, text: (a.innerText || "").replace(/\s+/g, " ").trim() })).filter(
          (l) => l.href.startsWith("http") && /\/id-\d+\//.test(l.href) && !/(login|cadastro|anuncie|minha conta|privacidade|termos|simulador|precificador|blog|app-store|google-play|play.google|itunes.apple)/i.test(l.href + l.text)
        );
      });
      const seen = /* @__PURE__ */ new Set();
      for (const l of individual) {
        if (listings.length >= MAX_LISTINGS_PER_PORTAL) break;
        if (seen.has(l.href)) continue;
        seen.add(l.href);
        try {
          await page.goto(l.href, { waitUntil: "domcontentloaded", timeout: NAV_TIMEOUT });
          await page.waitForTimeout(SETTLE_MS);
          const listing = await extractChavesListing(page, l.href, city, transacao);
          if (listing) listings.push(listing);
        } catch (e) {
          errors.push(`an\xFAncio ${l.href}: ${e instanceof Error ? e.message : String(e)}`);
        }
      }
    } catch (e) {
      errors.push(`${city.city}/${city.state}: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      await context.close().catch(() => {
      });
    }
  }
  const result = {
    providerId: "chavesnamao",
    name: "Chaves na M\xE3o",
    kind: "dados_abertos_publicos",
    dataNature: "anuncio",
    status: listings.length ? "sucesso" : errors.length ? "erro" : "vazio",
    returnedCount: listings.length,
    message: `${inspectedCities} cidade(s) consultada(s), ${listings.length} an\xFAncio(s) individual(is) coletado(s). ${errors.length ? errors.join("; ") : ""}`.slice(0, 700),
    elapsedMs: Date.now() - started
  };
  return { listings, result };
}
async function extractChavesListing(page, url, city, transacao) {
  const title = await page.title().catch(() => "");
  const html = await page.content().catch(() => "");
  const jsonLd = extractJsonLd(html);
  const og = extractOg(html);
  const webPage = jsonLd.find((o) => o["@type"] === "WebPage") || {};
  const datePublished = webPage.datePublished || webPage.dateModified;
  const price = parseBrNumber(og["og:description"]) ?? extractPriceFromBody(html);
  const area = extractAreaFromBody(html);
  const bodyText = await page.locator("body").innerText().catch(() => "").then(clean);
  const externalId = extractIdFromUrl(url);
  if (!price || !area) return null;
  const ogImage = og["og:image"] ? [og["og:image"]] : [];
  const domImages = extractImageUrls(html).filter((u) => /imn\/|imoveis\//.test(u) || u.includes("chavesnamao"));
  const allImages = [...ogImage, ...domImages];
  const images = [];
  const seenImg = /* @__PURE__ */ new Set();
  let position = 0;
  for (const src of allImages) {
    if (images.length >= MAX_IMAGES_PER_LISTING) break;
    if (seenImg.has(src)) continue;
    seenImg.add(src);
    images.push({
      url: src,
      highResUrl: src.replace(/\/\d{3,4}x\d{3,4}\//, "/1200x0630/"),
      thumbnailUrl: src,
      position: position++,
      isMain: position === 0,
      portal: "chavesnamao",
      listingUrl: url,
      collectedAtIso: nowIso(),
      alt: void 0,
      caption: void 0
    });
  }
  return {
    providerId: "chavesnamao",
    sourceName: "Chaves na M\xE3o",
    externalId,
    listingUrl: url,
    title: clean(title) || clean(webPage.name) || `Im\xF3vel \xE0 ${transacao} \u2014 ${city.city}/${city.state}`,
    description: clean(webPage.description ?? og["og:description"]),
    propertyCategory: "urbano",
    propertyType: "Apartamento",
    transactionType: "oferta",
    dataNature: "anuncio",
    usageTerms: "Dados p\xFAblicos exibidos na p\xE1gina do an\xFAncio (Chaves na M\xE3o); consultar termos e atribuir a fonte.",
    confidenceLevel: "media",
    limitations: 'Pre\xE7o anunciado, n\xE3o pre\xE7o efetivamente negociado. Endere\xE7o pode ser aproximado ("Localiza\xE7\xE3o aproximada").',
    totalPrice: price,
    area,
    address: extractAddressFromBody(bodyText),
    neighborhood: extractNeighborhoodFromBody(bodyText),
    city: city.city,
    state: city.state,
    latitude: void 0,
    longitude: void 0,
    bedrooms: extractBedroomsFromBody(bodyText),
    bathrooms: extractBathroomsFromBody(bodyText),
    parkingSpaces: extractParkingFromBody(bodyText),
    standard: void 0,
    conservation: void 0,
    publishedAt: datePublished,
    images
  };
}
function imovelwebSearchUrl(city, uf, transacao) {
  const c = city.toLowerCase().replace(/ /g, "-");
  const u = uf.toLowerCase();
  const action = transacao === "venda" ? "venda" : "aluguel";
  return `https://www.imovelweb.com.br/apartamentos-${action}-${c}-${u}.html`;
}
async function collectImovelweb(browser, cities, transacao) {
  const listings = [];
  const started = Date.now();
  let inspectedCities = 0;
  let errors = [];
  let cloudflare = false;
  for (const city of cities) {
    if (listings.length >= MAX_LISTINGS_PER_PORTAL) break;
    inspectedCities++;
    const { context, page } = await newPage(browser);
    try {
      const url = imovelwebSearchUrl(city.city, city.state, transacao);
      const g = await gotoSafe(page, url);
      if (!g.ok) {
        errors.push(`${city.city}/${city.state}: ${g.error}`);
        continue;
      }
      if (g.status && g.status >= 400) {
        if (/cloudflare|segurança|verificação/i.test(await page.title().catch(() => ""))) cloudflare = true;
        errors.push(`${city.city}/${city.state}: HTTP ${g.status}`);
        continue;
      }
      const pageListings = await extractImovelwebFromSearch(page, url, city, transacao);
      listings.push(...pageListings);
    } catch (e) {
      errors.push(`${city.city}/${city.state}: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      await context.close().catch(() => {
      });
    }
  }
  const result = {
    providerId: "imovelweb",
    name: "Imovelweb",
    kind: "dados_abertos_publicos",
    dataNature: "anuncio",
    status: listings.length ? "sucesso" : errors.length ? "erro" : "vazio",
    returnedCount: listings.length,
    message: `${inspectedCities} cidade(s) consultada(s), ${listings.length} an\xFAncio(s) coletado(s) na p\xE1gina de busca. P\xE1ginas individuais bloqueadas por Cloudflare. ${errors.length ? errors.join("; ") : ""}`.slice(0, 700),
    elapsedMs: Date.now() - started
  };
  if (cloudflare) result.limitations = "An\xFAncios individuais bloqueados por Cloudflare (verifica\xE7\xE3o de bot). Apenas a listagem de busca est\xE1 acess\xEDvel.";
  return { listings, result };
}
async function extractImovelwebFromSearch(page, url, city, transacao) {
  const listings = [];
  const cards = await page.evaluate(() => {
    const items = Array.from(document.querySelectorAll("a[href]"));
    return items.map((a) => ({ href: a.href, text: (a.innerText || "").replace(/\s+/g, " ").trim() })).filter(
      (l) => l.href.startsWith("http") && /\/propriedades\/.+-\d{7,}\.html/.test(l.href)
    );
  });
  const seen = /* @__PURE__ */ new Set();
  for (const c of cards) {
    if (listings.length >= MAX_LISTINGS_PER_PORTAL) break;
    if (seen.has(c.href)) continue;
    seen.add(c.href);
    const text = c.text;
    const priceNum = parseBrNumber(text);
    const areaM = text.match(/(\d{2,4})\s*m²?/i);
    const bedsM = text.match(/(\d)\s*(quarto|dormit[oó]rio)/i);
    const bathsM = text.match(/(\d)\s*banheiro/i);
    const parksM = text.match(/(\d)\s*vaga/i);
    const areaNum = areaM ? parseBrNumber(areaM[1]) : void 0;
    if (!priceNum || !areaNum) continue;
    listings.push({
      providerId: "imovelweb",
      sourceName: "Imovelweb",
      externalId: extractIdFromUrl(c.href),
      listingUrl: c.href,
      title: clean(text).slice(0, 220) || `Apartamento \xE0 ${transacao} \u2014 ${city.city}/${city.state}`,
      description: void 0,
      propertyCategory: "urbano",
      propertyType: "Apartamento",
      transactionType: "oferta",
      dataNature: "anuncio",
      usageTerms: "Dados da listagem de busca p\xFAblica (Imovelweb); consultar termos da fonte.",
      confidenceLevel: "baixa",
      limitations: "Campos extra\xEDdos da listagem de busca (n\xE3o da p\xE1gina individual). P\xE1gina individual bloqueada por Cloudflare.",
      totalPrice: priceNum,
      area: areaNum,
      address: void 0,
      neighborhood: void 0,
      city: city.city,
      state: city.state,
      latitude: void 0,
      longitude: void 0,
      bedrooms: bedsM ? Number(bedsM[1]) : void 0,
      bathrooms: bathsM ? Number(bathsM[1]) : void 0,
      parkingSpaces: parksM ? Number(parksM[1]) : void 0,
      standard: void 0,
      conservation: void 0,
      publishedAt: void 0,
      images: []
    });
  }
  return listings;
}
async function collectBlockedPortal(providerId, name, cities, transacao, blockNote) {
  const started = Date.now();
  const result = {
    providerId,
    name,
    kind: "dados_abertos_publicos",
    dataNature: "anuncio",
    status: "erro",
    returnedCount: 0,
    message: `${cities.length} cidade(s) planejada(s), 0 an\xFAncio(s) coletado(s). ${blockNote}`,
    elapsedMs: Date.now() - started
  };
  return { listings: [], result };
}
async function collectNationalPortalListings(criteria, options = {}) {
  const transacao = options.transacao ?? "venda";
  const cities = options.cities ?? [{ city: criteria.city, state: criteria.state }];
  const listings = [];
  const providers = [];
  const browser = await launchBrowser();
  try {
    try {
      const r = await collectQuintoAndar(browser, cities, transacao);
      listings.push(...r.listings);
      providers.push(r.result);
    } catch (e) {
      providers.push(portalError("quintoandar", "QuintoAndar", e));
    }
    try {
      const r = await collectChavesNaMao(browser, cities, transacao);
      listings.push(...r.listings);
      providers.push(r.result);
    } catch (e) {
      providers.push(portalError("chavesnamao", "Chaves na M\xE3o", e));
    }
    try {
      const r = await collectImovelweb(browser, cities, transacao);
      listings.push(...r.listings);
      providers.push(r.result);
    } catch (e) {
      providers.push(portalError("imovelweb", "Imovelweb", e));
    }
    try {
      const r = await collectBlockedPortal(
        "zapimoveis",
        "ZAP Im\xF3veis",
        cities,
        transacao,
        "Acesso bloqueado por Cloudflare (403 Attention Required) nas p\xE1ginas de busca e an\xFAncio. Sem autoriza\xE7\xE3o n\xE3o h\xE1 coleta."
      );
      providers.push(r.result);
    } catch (e) {
      providers.push(portalError("zapimoveis", "ZAP Im\xF3veis", e));
    }
    try {
      const r = await collectBlockedPortal(
        "vivareal",
        "Viva Real",
        cities,
        transacao,
        "Acesso bloqueado por Cloudflare (403/404) nas p\xE1ginas de busca e an\xFAncio. Sem autoriza\xE7\xE3o n\xE3o h\xE1 coleta."
      );
      providers.push(r.result);
    } catch (e) {
      providers.push(portalError("vivareal", "Viva Real", e));
    }
  } finally {
    await browser.close().catch(() => {
    });
  }
  return { listings, providers };
}
function portalError(providerId, name, e) {
  return {
    providerId,
    name,
    kind: "dados_abertos_publicos",
    dataNature: "anuncio",
    status: "erro",
    returnedCount: 0,
    message: `Falha na coleta: ${e instanceof Error ? e.message : String(e)}`,
    elapsedMs: 0
  };
}
function extractPriceFromBody(html) {
  const m = html.match(/R\$\s*([\d.]+(?:[\d]{3})*(?:[\d]{1,2})?)/);
  return m ? parseBrNumber(m[1]) : void 0;
}
function extractAreaFromBody(html) {
  const m = html.match(/(\d{2,4})\s*m²\s*(úteis|totais|privativos)?/i);
  return m ? parseBrNumber(m[1]) : void 0;
}
function extractAddressFromBody(text) {
  const m = text.match(/(?:Rua|Avenida|Av\.|Alameda|Travessa|Estrada|Rodovia)\s+[^,]+/i);
  return m ? clean(m[0]) : void 0;
}
function extractNeighborhoodFromBody(text) {
  const m = text.match(/bairro\s+([^,.]+)/i);
  return m ? clean(m[1]) : void 0;
}
function extractBedroomsFromBody(text) {
  const m = text.match(/(\d)\s*(quarto|dormit[oó]rio)/i);
  return m ? Number(m[1]) : void 0;
}
function extractBathroomsFromBody(text) {
  const m = text.match(/(\d)\s*banheiro/i);
  return m ? Number(m[1]) : void 0;
}
function extractParkingFromBody(text) {
  const m = text.match(/(\d)\s*vaga/i);
  return m ? Number(m[1]) : void 0;
}

// src/server/nationalMarketCollectors.ts
var UA2 = "LaudoFacilMarketResearch/2.0 (+pesquisa-publica; contato: suporte)";
var MAX_RESOURCE_BYTES = 5 * 1024 * 1024;
var MAX_ROWS_PER_RESOURCE = 2500;
var MAX_ITBI_DATASETS = 4;
var MAX_LISTING_PAGES = 3;
var requestCache = /* @__PURE__ */ new Map();
var robotsCache = /* @__PURE__ */ new Map();
function safeText(value, max = 500) {
  return typeof value === "string" ? value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";
}
function parseNumber(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value > 0 ? value : void 0;
  if (typeof value !== "string") return void 0;
  let s = value.replace(/[^\d,.-]/g, "").trim();
  if (!s) return void 0;
  if (s.includes(",") && s.includes(".")) s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  else if (s.includes(",")) s = s.replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : void 0;
}
function parseCsv(text) {
  const rows = [];
  const firstLine = text.split(/\r?\n/, 1)[0] || "";
  const delimiter = (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ";" : ",";
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' && quoted && text[i + 1] === '"') {
      cell += '"';
      i++;
    } else if (c === '"') quoted = !quoted;
    else if (c === delimiter && !quoted) {
      row.push(cell);
      cell = "";
    } else if ((c === "\n" || c === "\r") && !quoted) {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      if (row.some((v) => v.trim())) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((v) => v.trim())) rows.push(row);
  return rows;
}
function headerIndex(headers, patterns) {
  return headers.findIndex((h) => patterns.some((p) => p.test(normalizeText(h).replace(/[^a-z0-9]/g, ""))));
}
var PRICE_HEADERS = [/^(valortransacao|valortransacaodeclarado|valortransmitido|valortransmissao|valoroperacao|precotransacao|valorvenda|valornegocio|valordeclarado|valordeclaradotransacao|precovenda|valortransferencia)$/];
var AREA_HEADERS = [/^(areaprivativa|areautil|areaconstruida|areaunidade|areaimovel|areatotal|area(m2)?|metragem)$/];
var ADDRESS_HEADERS = [/^(endereco|logradouro|enderecocompleto|rua|localizacao|imovelendereco)$/];
var CITY_HEADERS = [/^(municipio|cidade|nomemunicipio)$/];
var UF_HEADERS = [/^(uf|estado|siglauf)$/];
var DATE_HEADERS = [/^(datatransacao|dataoperacao|datavenda|datatransmissao|dataregistro|datafato|data)$/];
function isExcludedPriceHeader(header) {
  const h = normalizeText(header).replace(/[^a-z0-9]/g, "");
  return /(valorvenal|basecalculo|valorreferencia|valoravaliacao|valoriptu|valoritbi|impostodevido)/.test(h);
}
function rowToItbiListing(headers, values, criteria, dataset, resource) {
  const priceIdx = headerIndex(headers, PRICE_HEADERS);
  const areaPatterns = /terreno|lote|gleba/i.test(criteria.propertyType) ? [/^areaterreno$/, ...AREA_HEADERS] : AREA_HEADERS;
  const areaIdx = headerIndex(headers, areaPatterns);
  if (priceIdx < 0 || areaIdx < 0 || isExcludedPriceHeader(headers[priceIdx])) return null;
  const price = parseNumber(values[priceIdx]);
  const area = parseNumber(values[areaIdx]);
  if (!price || !area || price < 1e3 || area < 5 || area > 1e8) return null;
  const cityIdx = headerIndex(headers, CITY_HEADERS);
  const ufIdx = headerIndex(headers, UF_HEADERS);
  const cityValue = cityIdx >= 0 ? safeText(values[cityIdx], 100) : "";
  const ufValue = ufIdx >= 0 ? safeText(values[ufIdx], 8).toUpperCase() : "";
  if (cityValue && normalizeText(cityValue) !== normalizeText(criteria.city)) return null;
  if (ufValue && ufValue !== criteria.state.toUpperCase()) return null;
  const addressIdx = headerIndex(headers, ADDRESS_HEADERS);
  const dateIdx = headerIndex(headers, DATE_HEADERS);
  const address = addressIdx >= 0 ? safeText(values[addressIdx], 240) : "";
  const date = dateIdx >= 0 ? safeText(values[dateIdx], 32) : "";
  const id = values.find((v, i) => /(id|codigo|inscricao|matricula|numero)/i.test(headers[i] || "") && safeText(v, 100)) || void 0;
  const title = `Transa\xE7\xE3o imobili\xE1ria registrada \u2014 ${cityValue || criteria.city}/${ufValue || criteria.state}`;
  return {
    providerId: "itbi_nacional_aberto",
    sourceName: safeText(dataset.organization?.title || dataset.organization?.name || dataset.title || "Base p\xFAblica municipal de ITBI", 180),
    externalId: id ? `itbi:${id}` : void 0,
    listingUrl: safeText(resource.url, 600),
    title,
    description: `Registro extra\xEDdo do conjunto p\xFAblico \u201C${safeText(dataset.title, 180)}\u201D. Campo de pre\xE7o: ${headers[priceIdx]}; campo de \xE1rea: ${headers[areaIdx]}.`,
    propertyCategory: criteria.propertyCategory,
    propertyType: criteria.propertyType,
    transactionType: "transacao",
    dataNature: "transacao",
    usageTerms: safeText(dataset.license_title || "Licen\xE7a informada pelo cat\xE1logo; conferir termos do conjunto original.", 240),
    confidenceLevel: "media",
    limitations: "Registro extra\xEDdo de arquivo p\xFAblico de ITBI. A natureza do pre\xE7o e a \xE1rea devem ser conferidas no dicion\xE1rio de dados e na fonte original; n\xE3o confundir base de c\xE1lculo ou valor venal com pre\xE7o declarado.",
    totalPrice: price,
    area,
    address: address || void 0,
    city: cityValue || criteria.city,
    state: ufValue || criteria.state,
    publishedAt: date || safeText(dataset.metadata_modified, 20) || void 0
  };
}
async function fetchText(url, maxBytes = MAX_RESOURCE_BYTES) {
  const cached = requestCache.get(url.toString());
  if (cached && Date.now() - cached.at < 30 * 6e4) return cached.value;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const response = await fetch(url.toString(), {
      headers: { "User-Agent": UA2, Accept: "text/html,application/json,text/csv,*/*" },
      redirect: "error",
      signal: controller.signal
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const declared = Number(response.headers.get("content-length") || 0);
    if (declared > maxBytes) throw new Error("Arquivo excede o limite de coleta.");
    const text = await response.text();
    if (new TextEncoder().encode(text).byteLength > maxBytes) throw new Error("Resposta excede o limite de coleta.");
    requestCache.set(url.toString(), { at: Date.now(), value: text });
    return text;
  } finally {
    clearTimeout(timer);
  }
}
function extractRows(payload) {
  if (Array.isArray(payload)) return payload.filter((v) => v && typeof v === "object");
  if (!payload || typeof payload !== "object") return [];
  const p = payload;
  for (const key of ["records", "results", "data", "items"]) {
    if (Array.isArray(p[key])) {
      const arr = p[key];
      return arr.map((v) => v && typeof v === "object" && "record" in v ? v.record : v).filter((v) => v && typeof v === "object");
    }
  }
  return [];
}
function recordsToListings(records, criteria, dataset, resource) {
  if (!records.length) return [];
  const headers = Object.keys(records[0]);
  return records.slice(0, MAX_ROWS_PER_RESOURCE).map((record) => rowToItbiListing(headers, headers.map((h) => String(record[h] ?? "")), criteria, dataset, resource)).filter((v) => Boolean(v));
}
async function collectCkanItbi(criteria) {
  const started = Date.now();
  const listings = [];
  let relevant = [];
  let inspected = 0;
  try {
    const url = validateSafeOutboundHttpsUrl("https://dados.gov.br/api/3/action/package_search", ["dados.gov.br"]);
    if (!url) throw new Error("Cat\xE1logo nacional de dados abertos indispon\xEDvel.");
    url.searchParams.set("q", 'ITBI OR "transmiss\xE3o de bens im\xF3veis" OR "transa\xE7\xF5es imobili\xE1rias"');
    url.searchParams.set("rows", "50");
    const payload = JSON.parse(await fetchText(url, 2 * 1024 * 1024));
    const datasets = Array.isArray(payload?.result?.results) ? payload.result.results : [];
    relevant = datasets.filter((d) => /itbi|transmiss[aã]o.*im[oó]ve|transa[cç][aã]o.*imob/i.test(`${d.title || ""} ${d.notes || ""}`)).slice(0, MAX_ITBI_DATASETS);
    for (const dataset of relevant) {
      const resources = Array.isArray(dataset.resources) ? dataset.resources : [];
      for (const resource of resources.slice(0, 3)) {
        if (inspected >= 4 || listings.length >= 1200) break;
        const rawUrl = safeText(resource.url, 1200);
        const resourceUrl = validateSafeOutboundHttpsUrl(rawUrl);
        if (!resourceUrl) continue;
        const format = safeText(resource.format, 20).toLowerCase();
        if (!/csv|json|geojson/.test(format) && !/\.(csv|json|geojson)(\?|$)/i.test(resourceUrl.pathname + resourceUrl.search)) continue;
        inspected++;
        try {
          const text = await fetchText(resourceUrl);
          if (/json|geojson/.test(format) || /^[\s]*[\[{]/.test(text)) {
            const rows = extractRows(JSON.parse(text));
            listings.push(...recordsToListings(rows, criteria, dataset, resource));
          } else {
            const rows = parseCsv(text);
            if (rows.length < 2) continue;
            const headers = rows[0].map((v) => v.replace(/^\uFEFF/, "").trim());
            for (const row of rows.slice(1, MAX_ROWS_PER_RESOURCE + 1)) {
              const item = rowToItbiListing(headers, row, criteria, dataset, resource);
              if (item) listings.push(item);
            }
          }
        } catch {
        }
      }
    }
  } catch {
  }
  try {
    const discoveredListings = await collectItbiFromWebDiscovery(criteria);
    listings.push(...discoveredListings);
  } catch {
  }
  return {
    listings,
    result: {
      providerId: "itbi_nacional_aberto",
      name: "ITBI \u2014 descoberta e coleta em dados abertos",
      kind: "dados_abertos_publicos",
      dataNature: "transacao",
      status: listings.length ? "sucesso" : "vazio",
      returnedCount: listings.length,
      elapsedMs: Date.now() - started,
      message: `${relevant.length} conjunto(s) ITBI descoberto(s), ${inspected} arquivo(s) examinado(s), ${listings.length} registro(s) com pre\xE7o e \xE1rea individualizados. A cobertura depende da publica\xE7\xE3o e do formato dos dados.`
    }
  };
}
function decodeHtml(value) {
  return value.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}
function getJsonLdObjects(html) {
  const out = [];
  const scripts = html.match(/<script[^>]+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi) || [];
  for (const script of scripts) {
    const raw = script.replace(/^.*?>/s, "").replace(/<\/script>$/i, "").trim();
    try {
      const value = JSON.parse(raw);
      const walk = (node) => {
        if (!node || typeof node !== "object") return;
        if (Array.isArray(node)) {
          node.forEach(walk);
          return;
        }
        out.push(node);
        if (node["@graph"]) walk(node["@graph"]);
        if (node.itemListElement) walk(node.itemListElement);
        if (node.mainEntity) walk(node.mainEntity);
        if (node.item) walk(node.item);
      };
      walk(value);
    } catch {
    }
  }
  return out;
}
function nestedValue(obj, keys) {
  for (const key of keys) {
    const value = obj?.[key];
    if (value !== void 0 && value !== null) return value;
  }
  return void 0;
}
function listingFromPage(url, html, criteria) {
  const objects = getJsonLdObjects(html);
  const candidate = objects.find((o) => /product|realestate|apartment|house|offer|residence/i.test(String(o["@type"] || "")) || o.offers || o.floorSize);
  const offers = candidate?.offers?.[0] || candidate?.offers || {};
  const price = parseNumber(nestedValue(offers, ["price", "lowPrice"]) ?? nestedValue(candidate, ["price"]));
  const floor = candidate?.floorSize;
  const area = parseNumber(typeof floor === "object" ? floor.value : floor) || parseNumber(candidate?.additionalProperty?.find?.((p) => /area|metragem/i.test(p.name || ""))?.value);
  if (!price || !area) return null;
  const addressObj = candidate?.address || {};
  const address = typeof addressObj === "string" ? safeText(addressObj, 220) : safeText(addressObj.streetAddress, 220);
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = decodeHtml(safeText(titleMatch?.[1] || candidate?.name || "Im\xF3vel anunciado", 220));
  const description = decodeHtml(safeText(candidate?.description || "", 500));
  const city = safeText(addressObj.addressLocality, 100);
  const rawState = safeText(addressObj.addressRegion, 80);
  const neighborhood = safeText(addressObj.addressNeighborhood || addressObj.sublocality || addressObj.addressSuburb, 120);
  const zipCode = safeText(addressObj.postalCode, 20);
  const collectedAtIso = (/* @__PURE__ */ new Date()).toISOString();
  const rawImages = Array.isArray(candidate?.image) ? candidate.image : [candidate?.image];
  const images = rawImages.map((item) => typeof item === "string" ? item : item?.url || item?.contentUrl).filter((value) => typeof value === "string").map((value) => validateSafeOutboundHttpsUrl(value)?.toString()).filter((value) => Boolean(value)).slice(0, 8).map((imageUrl, position) => ({
    url: imageUrl,
    position,
    isMain: position === 0,
    portal: url.hostname.replace(/^www\./, ""),
    listingUrl: url.toString(),
    collectedAtIso
  }));
  const stateMap = { "rio grande do sul": "RS", "sao paulo": "SP", "rio de janeiro": "RJ", "minas gerais": "MG", "parana": "PR", "santa catarina": "SC", "bahia": "BA", "pernambuco": "PE", "ceara": "CE", "goias": "GO", "distrito federal": "DF", "espirito santo": "ES", "mato grosso": "MT", "mato grosso do sul": "MS", "para": "PA", "paraiba": "PB", "rio grande do norte": "RN", "maranhao": "MA", "piaui": "PI", "amazonas": "AM", "rondonia": "RO", "roraima": "RR", "acre": "AC", "amapa": "AP", "alagoas": "AL", "sergipe": "SE", "tocantins": "TO" };
  const state = stateMap[normalizeText(rawState)] || rawState.toUpperCase();
  if (!city || !rawState || normalizeText(city) !== normalizeText(criteria.city) || state !== criteria.state.toUpperCase()) return null;
  const currency = safeText(offers?.priceCurrency || candidate?.priceCurrency, 8).toUpperCase();
  if (currency && currency !== "BRL") return null;
  const geo = candidate?.geo || {};
  const latitude = parseNumber(geo.latitude);
  const longitude = parseNumber(geo.longitude);
  return {
    providerId: "internet_anuncios",
    sourceName: url.hostname.replace(/^www\./, ""),
    externalId: candidate?.sku || candidate?.productID || void 0,
    listingUrl: url.toString(),
    title,
    description,
    propertyCategory: criteria.propertyCategory,
    propertyType: criteria.propertyType,
    transactionType: "oferta",
    dataNature: "anuncio",
    usageTerms: "Dados p\xFAblicos exibidos na p\xE1gina de origem; consultar termos e atribuir a fonte.",
    confidenceLevel: "media",
    limitations: "Pre\xE7o anunciado, n\xE3o pre\xE7o efetivamente negociado. Dados extra\xEDdos de metadados estruturados publicados pela p\xE1gina.",
    totalPrice: price,
    area,
    address: safeText(addressObj.streetAddress, 220) || address || void 0,
    neighborhood: neighborhood || void 0,
    zipCode: zipCode || void 0,
    city,
    state,
    latitude,
    longitude,
    bedrooms: parseNumber(candidate?.numberOfBedrooms),
    bathrooms: parseNumber(candidate?.numberOfBathroomsTotal),
    parkingSpaces: parseNumber(candidate?.numberOfParkingSpaces),
    images: images.length ? images : void 0,
    publishedAt: safeText(candidate?.datePosted, 32) || void 0
  };
}
async function robotsAllows(url) {
  const base = url.origin;
  let rules = robotsCache.get(base);
  if (!rules || Date.now() - rules.at > 6 * 60 * 6e4) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    try {
      const response = await fetch(new URL("/robots.txt", base), {
        headers: { "User-Agent": UA2, Accept: "text/plain" },
        redirect: "error",
        signal: controller.signal
      });
      if (response.status === 404 || response.status === 410) {
        rules = { at: Date.now(), rules: [] };
      } else if (!response.ok) {
        return false;
      } else {
        const text = await response.text();
        const lines = text.slice(0, 256 * 1024).split(/\r?\n/);
        let applies = false;
        const blocked = [];
        for (const line of lines) {
          const [key, ...rest] = line.split(":");
          const k = (key || "").trim().toLowerCase();
          const v = rest.join(":").trim();
          if (k === "user-agent") applies = v === "*" || /laudofacil/i.test(v);
          else if (applies && k === "disallow" && v) blocked.push(v);
        }
        rules = { at: Date.now(), rules: blocked };
      }
      robotsCache.set(base, rules);
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }
  return !rules.rules.some((rule) => url.pathname.startsWith(rule));
}
async function searchDuckDuckGo(query) {
  const url = validateSafeOutboundHttpsUrl("https://html.duckduckgo.com/html/", ["html.duckduckgo.com"]);
  if (!url) return [];
  url.searchParams.set("q", query);
  const html = await fetchText(url, 2 * 1024 * 1024);
  const links = [...html.matchAll(/<a[^>]+class=["'][^"']*result__a[^"']*["'][^>]+href=["']([^"']+)["'][^>]*>/gi)].map((match) => decodeHtml(match[1])).map((raw) => {
    try {
      const parsed = new URL(raw, "https://html.duckduckgo.com");
      const target = parsed.searchParams.get("uddg");
      return target || parsed.toString();
    } catch {
      return "";
    }
  }).filter(Boolean);
  return Array.from(new Set(links)).slice(0, MAX_LISTING_PAGES);
}
async function collectItbiFromWebDiscovery(criteria) {
  const queries = [
    `ITBI dados abertos CSV ${criteria.city} ${criteria.state}`,
    `base ITBI transa\xE7\xF5es imobili\xE1rias download ${criteria.city} ${criteria.state}`
  ];
  const discovered = /* @__PURE__ */ new Set();
  const queryResults = await Promise.allSettled(queries.map(searchDuckDuckGo));
  for (const item of queryResults) if (item.status === "fulfilled") item.value.forEach((url) => discovered.add(url));
  const listings = [];
  let resourcesRead = 0;
  for (const raw of Array.from(discovered).slice(0, 3)) {
    const pageUrl = validateSafeOutboundHttpsUrl(raw);
    if (!pageUrl || !await robotsAllows(pageUrl)) continue;
    try {
      let resources = [];
      let pageTitle = pageUrl.hostname;
      if (/\.(csv|json|geojson)(\?|$)/i.test(pageUrl.pathname + pageUrl.search)) {
        resources = [pageUrl.toString()];
      } else {
        const html = await fetchText(pageUrl, 15e5);
        const lowerHtml = html.toLowerCase();
        const titleStart = lowerHtml.indexOf("<title");
        const titleTagEnd = titleStart >= 0 ? html.indexOf(">", titleStart) : -1;
        const titleEnd = titleTagEnd >= 0 ? lowerHtml.indexOf("</title>", titleTagEnd + 1) : -1;
        const titleText = titleEnd >= 0 ? html.slice(titleTagEnd + 1, titleEnd) : "";
        pageTitle = decodeHtml(safeText(titleText || pageUrl.hostname, 180));
        resources = [...html.matchAll(/href=["']([^"']+\.(?:csv|json|geojson)(?:\?[^"']*)?)["']/gi)].map((match) => {
          try {
            return new URL(decodeHtml(match[1]), pageUrl).toString();
          } catch {
            return "";
          }
        }).filter(Boolean);
      }
      for (const resourceRaw of resources.slice(0, 1)) {
        if (resourcesRead >= 3 || listings.length >= 1e3) break;
        const resourceUrl = validateSafeOutboundHttpsUrl(resourceRaw);
        if (!resourceUrl || !await robotsAllows(resourceUrl)) continue;
        resourcesRead++;
        try {
          const text = await fetchText(resourceUrl);
          const dataset = { title: pageTitle, organization: { title: pageUrl.hostname }, license_title: "Consultar licen\xE7a da fonte municipal original." };
          const resource = { url: resourceUrl.toString() };
          if (/json|geojson/i.test(resourceUrl.pathname) || /^[\s]*[\[{]/.test(text)) {
            listings.push(...recordsToListings(extractRows(JSON.parse(text)), criteria, dataset, resource));
          } else {
            const rows = parseCsv(text);
            if (rows.length < 2) continue;
            const headers = rows[0].map((v) => v.replace(/^\uFEFF/, "").trim());
            for (const row of rows.slice(1, MAX_ROWS_PER_RESOURCE + 1)) {
              const item = rowToItbiListing(headers, row, criteria, dataset, resource);
              if (item) listings.push(item);
            }
          }
        } catch {
        }
      }
    } catch {
    }
  }
  return listings;
}
async function collectInternetListings(criteria) {
  const started = Date.now();
  const location = [criteria.neighborhood, criteria.city, criteria.state, "Brasil"].filter(Boolean).join(" ");
  const type = criteria.propertyType || "im\xF3vel";
  const queries = [
    `${type} \xE0 venda ${location}`,
    `${type} venda ${location} pre\xE7o m\xB2`
  ];
  const urls = /* @__PURE__ */ new Set();
  const queryResults = await Promise.allSettled(queries.map(searchDuckDuckGo));
  for (const item of queryResults) if (item.status === "fulfilled") item.value.forEach((value) => urls.add(value));
  const listings = [];
  for (const raw of Array.from(urls).slice(0, MAX_LISTING_PAGES)) {
    const url = validateSafeOutboundHttpsUrl(raw);
    if (!url || !await robotsAllows(url)) continue;
    try {
      const html = await fetchText(url, 2 * 1024 * 1024);
      const listing = listingFromPage(url, html, criteria);
      if (listing) listings.push(listing);
    } catch {
    }
  }
  return {
    listings,
    result: {
      providerId: "internet_anuncios",
      name: "Pesquisa na internet \u2014 an\xFAncios imobili\xE1rios p\xFAblicos",
      kind: "dados_abertos_publicos",
      dataNature: "anuncio",
      status: listings.length ? "sucesso" : "vazio",
      returnedCount: listings.length,
      elapsedMs: Date.now() - started,
      message: `${urls.size} p\xE1gina(s) candidata(s) descobertas; ${listings.length} an\xFAncio(s) com pre\xE7o e \xE1rea estruturados coletados. P\xE1ginas sem dados verific\xE1veis foram descartadas.`
    }
  };
}
async function collectPublicDemoPropertyListings(criteria) {
  const { listings } = await collectInternetListings(criteria);
  return listings.filter(
    (item) => item.dataNature === "anuncio" && item.transactionType === "oferta" && Boolean(item.listingUrl && item.sourceName && item.city && item.state && item.totalPrice && item.area)
  );
}
async function collectNationalMarketEvidence(criteria) {
  const warnings = [];
  const results = await Promise.allSettled([
    collectCkanItbi(criteria),
    collectInternetListings(criteria),
    collectNationalPortalListings(criteria)
  ]);
  const listings = [];
  const providers = [];
  results.forEach((result) => {
    if (result.status === "fulfilled") {
      const value = result.value;
      if ("providers" in value) {
        listings.push(...value.listings);
        providers.push(...value.providers);
      } else {
        listings.push(...value.listings);
        providers.push(value.result);
      }
    } else {
      warnings.push("Uma fonte de coleta falhou temporariamente.");
    }
  });
  if (!providers.some((p) => p.returnedCount > 0)) warnings.push("Nenhuma fonte retornou compar\xE1veis individualizados com pre\xE7o e \xE1rea nesta execu\xE7\xE3o. Isso n\xE3o significa aus\xEAncia de mercado; as fontes podem n\xE3o publicar dados estruturados ou estar indispon\xEDveis.");
  return { listings, providers, warnings };
}

// src/server/nationalMarketResearch.ts
async function executeNationalMarketSearch(criteria) {
  const base = await executeMarketSearch(criteria);
  const collected = await collectNationalMarketEvidence(criteria);
  const collectedCandidates = collected.listings.map(
    (raw) => normalizeAndScoreCandidate(raw, base.criteriaUsed, base.searchId, base.executedAtIso)
  );
  const catalogCount = base.candidates.filter((c) => c.transactionType === "referencia" || c.dataNature === "outra_referencia").length;
  const existingComparables = base.candidates.filter((c) => c.transactionType !== "referencia" && c.dataNature !== "outra_referencia");
  const candidates = deduplicateCandidates([...existingComparables, ...collectedCandidates]);
  const counts = summarizeCandidatesCounts(candidates);
  const providersQueried = [...base.providersQueried, ...collected.providers];
  const transactionCount = candidates.filter((c) => c.dataNature === "transacao" && c.totalPrice && c.area).length;
  const listingCount = candidates.filter((c) => c.dataNature === "anuncio" && c.totalPrice && c.area).length;
  const errors = providersQueried.filter((p) => p.status === "erro").length;
  const hasEvidence = transactionCount + listingCount > 0;
  const lifecycleStatus = !hasEvidence && errors === providersQueried.length ? "falha_temporaria" : !hasEvidence ? "sem_referencias" : errors > 0 ? "parcial" : "concluida";
  const warnings = [...base.warnings.filter((w) => !w.startsWith("Pesquisa executada exclusivamente") && !w.startsWith("Nenhuma transa\xE7\xE3o/an\xFAncio individual gratuito foi obtido")), ...collected.warnings];
  warnings.push("A coleta usa somente p\xE1ginas e arquivos p\xFAblicos acess\xEDveis, sem autentica\xE7\xE3o ou contorno de bloqueios; a licen\xE7a e os termos de cada fonte ainda devem ser observados. Pre\xE7o anunciado nunca \xE9 tratado como transa\xE7\xE3o realizada.");
  if (transactionCount === 0) warnings.push("ITBI: nenhum registro individual com pre\xE7o de transa\xE7\xE3o e \xE1rea foi validado nesta execu\xE7\xE3o. N\xE3o foram tratados valor venal ou base de c\xE1lculo como pre\xE7o de venda.");
  if (listingCount === 0) warnings.push("Internet: nenhum an\xFAncio com pre\xE7o e \xE1rea estruturados foi validado nesta execu\xE7\xE3o.");
  const coverageNote = [
    `${transactionCount} transa\xE7\xE3o(\xF5es) individual(is) de ITBI`,
    `${listingCount} an\xFAncio(s) com pre\xE7o e \xE1rea`,
    `${catalogCount} refer\xEAncia(s) de cat\xE1logo (n\xE3o utiliz\xE1veis como compar\xE1veis)`
  ].join("; ") + ". A cobertura depende da publica\xE7\xE3o dos dados, da estrutura das p\xE1ginas e dos termos de acesso das fontes.";
  return {
    ...base,
    candidates,
    counts,
    providersQueried,
    warnings: Array.from(new Set(warnings)),
    lifecycleStatus,
    coverageNote,
    hasConfiguredCommercialProvider: false
  };
}
function listNationalMarketProviderStatuses(city, state) {
  return [
    ...listMarketProviderStatuses(city, state),
    {
      providerId: "itbi_nacional_aberto",
      name: "ITBI \u2014 descoberta e coleta de dados abertos",
      kind: "dados_abertos_publicos",
      dataNature: "transacao",
      transactionType: "transacao",
      configured: true,
      coverageNote: "Descoberta nacional de conjuntos p\xFAblicos e extra\xE7\xE3o de registros individualizados quando os arquivos oferecem pre\xE7o de transa\xE7\xE3o e \xE1rea.",
      requiresContract: false,
      envVarsRequired: [],
      limitations: "N\xE3o existe garantia de publica\xE7\xE3o uniforme por todos os munic\xEDpios. Valores venais e bases de c\xE1lculo s\xE3o exclu\xEDdos como pre\xE7o de venda.",
      usageTerms: "Respeitar a licen\xE7a e os termos de cada conjunto p\xFAblico."
    },
    {
      providerId: "internet_anuncios",
      name: "Pesquisa na internet \u2014 ofertas imobili\xE1rias",
      kind: "dados_abertos_publicos",
      dataNature: "anuncio",
      transactionType: "oferta",
      configured: true,
      coverageNote: "Descoberta de p\xE1ginas p\xFAblicas de an\xFAncios e extra\xE7\xE3o de metadados estruturados por CEP/regi\xE3o, munic\xEDpio e tipologia.",
      requiresContract: false,
      envVarsRequired: [],
      limitations: "Pre\xE7o anunciado n\xE3o equivale a pre\xE7o transacionado. Somente p\xE1ginas acess\xEDveis e permitidas por robots.txt e condi\xE7\xF5es de acesso s\xE3o processadas.",
      usageTerms: "Coleta limitada, sem autentica\xE7\xE3o, sem contornar bloqueios e respeitando robots.txt e termos de cada fonte."
    },
    {
      providerId: "quintoandar",
      name: "QuintoAndar \u2014 an\xFAncios imobili\xE1rios",
      kind: "dados_abertos_publicos",
      dataNature: "anuncio",
      transactionType: "oferta",
      configured: true,
      coverageNote: "Busca nacional por UF/cidade (venda e aluguel). P\xE1ginas individuais acess\xEDveis com JSON-LD (pre\xE7o, \xE1rea, quartos, banheiros, endere\xE7o, coordenadas, comodidades) e galeria de imagens. Funcionou em S\xE3o Paulo/SP, Salvador/BA e Curitiba/PR nos testes.",
      requiresContract: false,
      envVarsRequired: [],
      limitations: "Pre\xE7o anunciado, n\xE3o pre\xE7o efetivamente negociado. Sujeito a bloqueios pontuais e robots.txt do portal.",
      usageTerms: "Respeitar os termos de uso e robots.txt do QuintoAndar. Sem autentica\xE7\xE3o, sem contornar bloqueios."
    },
    {
      providerId: "chavesnamao",
      name: "Chaves na M\xE3o \u2014 an\xFAncios imobili\xE1rios",
      kind: "dados_abertos_publicos",
      dataNature: "anuncio",
      transactionType: "oferta",
      configured: true,
      coverageNote: "Busca nacional por UF/cidade (venda e aluguel). P\xE1ginas individuais com pre\xE7o, \xE1rea, quartos, banheiros, vagas, bairro e galeria de imagens (lazy loading). Funcionou em S\xE3o Paulo/SP, Salvador/BA e Curitiba/PR nos testes.",
      requiresContract: false,
      envVarsRequired: [],
      limitations: "Pre\xE7o anunciado, n\xE3o pre\xE7o efetivamente negociado. Endere\xE7o pode ser aproximado. Sujeito a bloqueios pontuais.",
      usageTerms: "Respeitar os termos de uso e robots.txt do Chaves na M\xE3o. Sem autentica\xE7\xE3o, sem contornar bloqueios."
    },
    {
      providerId: "imovelweb",
      name: "Imovelweb \u2014 an\xFAncios imobili\xE1rios",
      kind: "dados_abertos_publicos",
      dataNature: "anuncio",
      transactionType: "oferta",
      configured: true,
      coverageNote: "Busca por UF/cidade acess\xEDvel (venda e aluguel). P\xE1ginas individuais bloqueadas por Cloudflare; apenas a listagem de busca \xE9 coletada.",
      requiresContract: false,
      envVarsRequired: [],
      limitations: "P\xE1ginas individuais bloqueadas por Cloudflare (verifica\xE7\xE3o de bot). Campos extra\xEDdos da busca com confian\xE7a baixa. N\xE3o h\xE1 galeria de imagens por an\xFAncio acess\xEDvel.",
      usageTerms: "Respeitar os termos de uso e robots.txt do Imovelweb. Sem autentica\xE7\xE3o, sem contornar bloqueios."
    },
    {
      providerId: "zapimoveis",
      name: "ZAP Im\xF3veis \u2014 an\xFAncios imobili\xE1rios",
      kind: "dados_abertos_publicos",
      dataNature: "anuncio",
      transactionType: "oferta",
      configured: false,
      coverageNote: "Portal com abrang\xEAncia nacional (busca por UF/cidade identificada na homepage).",
      requiresContract: false,
      envVarsRequired: [],
      limitations: "Acesso bloqueado por Cloudflare (403 Attention Required) nas p\xE1ginas de busca e an\xFAncio nos testes realizados. Sem autoriza\xE7\xE3o n\xE3o h\xE1 coleta; conector preparado para operar quando houver autoriza\xE7\xE3o/acesso.",
      usageTerms: "Respeitar os termos de uso e robots.txt do ZAP Im\xF3veis. N\xE3o contornar bloqueios."
    },
    {
      providerId: "vivareal",
      name: "Viva Real \u2014 an\xFAncios imobili\xE1rios",
      kind: "dados_abertos_publicos",
      dataNature: "anuncio",
      transactionType: "oferta",
      configured: false,
      coverageNote: "Portal com abrang\xEAncia nacional (busca por UF/cidade identificada na homepage).",
      requiresContract: false,
      envVarsRequired: [],
      limitations: "Acesso bloqueado por Cloudflare (403/404) nas p\xE1ginas de busca e an\xFAncio nos testes realizados. Sem autoriza\xE7\xE3o n\xE3o h\xE1 coleta; conector preparado para operar quando houver autoriza\xE7\xE3o/acesso.",
      usageTerms: "Respeitar os termos de uso e robots.txt do Viva Real. N\xE3o contornar bloqueios."
    }
  ];
}

// server.ts
init_supabaseAdmin();

// src/agents/identities.ts
var AGENT_HUMAN_IDENTITIES = {
  // Liderança & Coordenação
  technical_director: {
    name: "Ricardo Almeida",
    roleTitle: "Diretor T\xE9cnico",
    shortBio: "Supervisiona a qualidade das an\xE1lises, define prioridades e consolida recomenda\xE7\xF5es t\xE9cnicas para sua revis\xE3o.",
    initials: "RA",
    avatarTone: "blue"
  },
  chief_of_staff: {
    name: "Helena Costa",
    roleTitle: "Coordenadora Executiva",
    shortBio: "Organiza seus pedidos, distribui tarefas entre os especialistas e mant\xE9m voc\xEA informado sobre o andamento.",
    initials: "HC",
    avatarTone: "indigo"
  },
  onboarding_guide: {
    name: "Clara Mendes",
    roleTitle: "Assistente de Cadastro e Implanta\xE7\xE3o",
    shortBio: "Acompanha a configura\xE7\xE3o inicial da organiza\xE7\xE3o e orienta o cadastro de clientes, im\xF3veis, trabalhos e documentos sem alterar dados sem confirma\xE7\xE3o.",
    initials: "CM",
    avatarTone: "sky"
  },
  // Departamento 01 — Pesquisa de Mercado
  market_research_lead: {
    name: "Marcelo Nogueira",
    roleTitle: "L\xEDder de Pesquisa de Mercado",
    shortBio: "Coordena a busca de compar\xE1veis, confere fontes e separa pre\xE7os anunciados de valores efetivamente negociados.",
    initials: "MN",
    avatarTone: "teal"
  },
  property_market_researcher: {
    name: "Lucas Ferreira",
    roleTitle: "Especialista em Compar\xE1veis",
    shortBio: "Localiza an\xFAncios e refer\xEAncias de im\xF3veis semelhantes ao avaliando com origem verificada.",
    initials: "LF",
    avatarTone: "teal"
  },
  public_data_researcher: {
    name: "Camila Duarte",
    roleTitle: "Analista de Bases P\xFAblicas",
    shortBio: "Consulta registros p\xFAblicos oficiais, \xEDndices municipais e dados do IBGE e cadastros urbanos.",
    initials: "CD",
    avatarTone: "sky"
  },
  private_data_researcher: {
    name: "Thiago Mendes",
    roleTitle: "Especialista em Fontes Licenciadas",
    shortBio: "Atua na integra\xE7\xE3o com bases privadas contratadas pelo escrit\xF3rio, respeitando licen\xE7as de uso.",
    initials: "TM",
    avatarTone: "slate"
  },
  geospatial_analyst: {
    name: "Rafael Oliveira",
    roleTitle: "Analista de Localiza\xE7\xE3o",
    shortBio: "Confere endere\xE7os, coordenadas e dist\xE2ncias reais entre o im\xF3vel e os compar\xE1veis encontrados.",
    initials: "RO",
    avatarTone: "sky"
  },
  comparable_data_analyst: {
    name: "Beatriz Martins",
    roleTitle: "Analista de Padroniza\xE7\xE3o",
    shortBio: "Remove an\xFAncios duplicados, padroniza medidas e classifica a ader\xEAncia de cada compar\xE1vel.",
    initials: "BM",
    avatarTone: "teal"
  },
  // Departamento 02 — Engenharia de Avaliações
  valuation_engineering_lead: {
    name: "Fernanda Ribeiro",
    roleTitle: "L\xEDder de Engenharia de Avalia\xE7\xF5es",
    shortBio: "Conduz os m\xE9todos avaliat\xF3rios, analisa a confiabilidade estat\xEDstica e prepara a mem\xF3ria de c\xE1lculo.",
    initials: "FR",
    avatarTone: "emerald"
  },
  comparative_method_specialist: {
    name: "Gustavo Rocha",
    roleTitle: "Especialista em M\xE9todo Comparativo",
    shortBio: "Realiza homogeneiza\xE7\xE3o por fatores e regress\xE3o linear com base nas amostras validadas.",
    initials: "GR",
    avatarTone: "emerald"
  },
  evolution_method_specialist: {
    name: "Patr\xEDcia Gomes",
    roleTitle: "Especialista em M\xE9todo Evolutivo",
    shortBio: "Avalia terreno e benfeitorias em im\xF3veis com poucos compar\xE1veis diretos dispon\xEDveis.",
    initials: "PG",
    avatarTone: "emerald"
  },
  statistical_analyst: {
    name: "Andr\xE9 Carvalho",
    roleTitle: "Analista Estat\xEDstico",
    shortBio: "Verifica dispers\xE3o, ader\xEAncia do modelo, pontos fora da curva e precis\xE3o das estimativas.",
    initials: "AC",
    avatarTone: "blue"
  },
  valuation_calculation_reviewer: {
    name: "Juliana Barbosa",
    roleTitle: "Revisora de C\xE1lculos",
    shortBio: "Confere se os fatores, \xE1reas e resultados est\xE3o coerentes com os dados registrados.",
    initials: "JB",
    avatarTone: "emerald"
  },
  // Departamento 03 — Documentação e Evidências
  documentation_lead: {
    name: "Mariana Souza",
    roleTitle: "L\xEDder de Documenta\xE7\xE3o e Evid\xEAncias",
    shortBio: "Revisa matr\xEDculas, plantas e comprovantes, apontando informa\xE7\xF5es ausentes ou divergentes no dossi\xEA.",
    initials: "MS",
    avatarTone: "amber"
  },
  document_reader: {
    name: "Bruno Teixeira",
    roleTitle: "Analista de Leitura Documental",
    shortBio: "Organiza e classifica os arquivos anexados ao dossi\xEA com aten\xE7\xE3o \xE0 integridade de cada item.",
    initials: "BT",
    avatarTone: "amber"
  },
  document_data_extractor: {
    name: "Larissa Pinto",
    roleTitle: "Especialista em Extra\xE7\xE3o de Dados",
    shortBio: "Identifica matr\xEDcula, \xE1reas e titularidade preservando sempre o v\xEDnculo com o documento original.",
    initials: "LP",
    avatarTone: "amber"
  },
  property_document_reviewer: {
    name: "Daniel Castro",
    roleTitle: "Revisor Documental",
    shortBio: "Sinaliza certid\xF5es pendentes e diverg\xEAncias entre o cadastro e os documentos anexados.",
    initials: "DC",
    avatarTone: "slate"
  },
  evidence_manager: {
    name: "Nat\xE1lia Vieira",
    roleTitle: "Gestora de Evid\xEAncias",
    shortBio: "Garante que toda conclus\xE3o t\xE9cnica aponte claramente a fonte, data e comprova\xE7\xE3o de origem.",
    initials: "NV",
    avatarTone: "amber"
  },
  // Departamento 04 — Normas e Conformidade
  compliance_lead: {
    name: "Henrique Moreira",
    roleTitle: "L\xEDder de Normas e Conformidade",
    shortBio: "Verifica se o trabalho atende aos requisitos documentais e normativos antes da revis\xE3o final.",
    initials: "HM",
    avatarTone: "indigo"
  },
  technical_standards_researcher: {
    name: "Renata Cardoso",
    roleTitle: "Especialista em Refer\xEAncias Normativas",
    shortBio: "Consulta refer\xEAncias t\xE9cnicas aplic\xE1veis j\xE1 cadastradas na plataforma e indica pontos para confer\xEAncia.",
    initials: "RC",
    avatarTone: "indigo"
  },
  technical_compliance_reviewer: {
    name: "Felipe Ara\xFAjo",
    roleTitle: "Revisor de Prontid\xE3o",
    shortBio: "Confere itens obrigat\xF3rios e aponta eventuais bloqueios antes da emiss\xE3o do laudo.",
    initials: "FA",
    avatarTone: "indigo"
  },
  report_requirements_analyst: {
    name: "Aline Freitas",
    roleTitle: "Analista de Requisitos de Laudo",
    shortBio: "Checa presen\xE7a de ART/RRT, respons\xE1vel t\xE9cnico, m\xE9todo adotado e anexos essenciais.",
    initials: "AF",
    avatarTone: "slate"
  },
  // Departamento 05 — Vistorias e Perícias
  inspection_lead: {
    name: "Carlos Eduardo Lima",
    roleTitle: "L\xEDder de Vistorias e Per\xEDcias",
    shortBio: "Organiza registros de campo e evid\xEAncias fotogr\xE1ficas, separando fatos observados de hip\xF3teses.",
    initials: "CL",
    avatarTone: "rose"
  },
  property_characterization_specialist: {
    name: "Vanessa Moura",
    roleTitle: "Especialista em Caracteriza\xE7\xE3o",
    shortBio: "Consolida padr\xE3o construtivo, estado de conserva\xE7\xE3o e infraestrutura informados para o im\xF3vel.",
    initials: "VM",
    avatarTone: "rose"
  },
  photo_evidence_analyst: {
    name: "Diego Santoro",
    roleTitle: "Analista de Registro Fotogr\xE1fico",
    shortBio: "Organiza fotos por ambiente e auxilia na descri\xE7\xE3o objetiva dos elementos vis\xEDveis.",
    initials: "DS",
    avatarTone: "rose"
  },
  building_condition_analyst: {
    name: "Sofia Rezende",
    roleTitle: "Especialista em Conserva\xE7\xE3o",
    shortBio: "Classifica manifesta\xE7\xF5es patol\xF3gicas e ocorr\xEAncias registradas em vistoria com criticidade.",
    initials: "SR",
    avatarTone: "rose"
  },
  inspection_report_specialist: {
    name: "Matheus Nery",
    roleTitle: "Analista de S\xEDntese de Vistoria",
    shortBio: "Prepara o resumo t\xE9cnico das constata\xE7\xF5es e limita\xE7\xF5es de acesso registradas em campo.",
    initials: "MN",
    avatarTone: "slate"
  },
  // Departamento 06 — Laudos e Produção Técnica
  technical_reports_lead: {
    name: "Carolina Monteiro",
    roleTitle: "L\xEDder de Reda\xE7\xE3o de Laudos",
    shortBio: "Estrutura minutas de laudo, memoriais e anexos prontos para a revis\xE3o e assinatura do respons\xE1vel t\xE9cnico.",
    initials: "CM",
    avatarTone: "blue"
  },
  report_composer: {
    name: "Pedro Henrique Dias",
    roleTitle: "Redator de Minutas",
    shortBio: "Re\xFAne os dados do im\xF3vel, compar\xE1veis e resultados em uma minuta clara e organizada.",
    initials: "PD",
    avatarTone: "blue"
  },
  valuation_memorial_writer: {
    name: "Tatiana Lopes",
    roleTitle: "Redatora de Mem\xF3ria de C\xE1lculo",
    shortBio: "Descreve m\xE9todo, fatores e estat\xEDsticas com fidelidade total aos n\xFAmeros apurados.",
    initials: "TL",
    avatarTone: "sky"
  },
  technical_editor: {
    name: "Gabriel Cunha",
    roleTitle: "Revisor Editorial T\xE9cnico",
    shortBio: "Melhora a clareza e a padroniza\xE7\xE3o do texto em portugu\xEAs t\xE9cnico sem alterar valores.",
    initials: "GC",
    avatarTone: "slate"
  },
  annexes_organizer: {
    name: "Isabela Campos",
    roleTitle: "Organizadora de Anexos",
    shortBio: "Monta o \xEDndice ordenado de documentos, fotos, mapas e planilhas vinculadas ao trabalho.",
    initials: "IC",
    avatarTone: "blue"
  },
  // Departamento 07 — Auditoria e Qualidade (Independente)
  quality_audit_lead: {
    name: "Eduardo Barros",
    roleTitle: "L\xEDder de Auditoria e Qualidade",
    shortBio: "Revisa de forma independente fontes, c\xE1lculos e consist\xEAncia t\xE9cnica antes da sua decis\xE3o final.",
    initials: "EB",
    avatarTone: "slate"
  },
  source_auditor: {
    name: "Priscila Azevedo",
    roleTitle: "Auditora de Fontes",
    shortBio: "Verifica se cada refer\xEAncia tem origem, data e natureza corretamente classificadas.",
    initials: "PA",
    avatarTone: "slate"
  },
  calculation_auditor: {
    name: "Rodrigo Melo",
    roleTitle: "Auditor de C\xE1lculos",
    shortBio: "Recalcula e confere independentemente os indicadores estat\xEDsticos e mem\xF3rias de c\xE1lculo.",
    initials: "RM",
    avatarTone: "slate"
  },
  technical_consistency_auditor: {
    name: "Beatriz Siqueira",
    roleTitle: "Auditora de Consist\xEAncia",
    shortBio: "Cruza documentos, vistoria, pesquisa e minuta para apontar qualquer contradi\xE7\xE3o.",
    initials: "BS",
    avatarTone: "slate"
  },
  report_quality_auditor: {
    name: "Marcos Tavares",
    roleTitle: "Auditor de Qualidade Final",
    shortBio: "Executa a checagem final de completude e clareza antes da aprova\xE7\xE3o do respons\xE1vel.",
    initials: "MT",
    avatarTone: "slate"
  }
};

// src/agents/catalog.ts
var HUMAN_AUTHORITY_ID = "human_responsible_technician";
var TECHNICAL_DIRECTOR_ID = "technical_director";
var CHIEF_OF_STAFF_ID = "chief_of_staff";
var ONBOARDING_GUIDE_ID = "onboarding_guide";
var AGENT_CONSTITUTION_VERSION = "1.0.0";
var PERMANENT_DEPARTMENTS = [
  {
    id: "executive",
    code: "DIR",
    name: "Dire\xE7\xE3o T\xE9cnica e Coordena\xE7\xE3o",
    leadAgentId: TECHNICAL_DIRECTOR_ID,
    description: "Supervis\xE3o t\xE9cnica de IA e coordena\xE7\xE3o executiva subordinadas \xE0 autoridade humana.",
    mission: "Garantir qualidade t\xE9cnica, coordena\xE7\xE3o e rastreabilidade sem substituir o respons\xE1vel humano.",
    order: 0
  },
  {
    id: "market_research",
    code: "D01",
    name: "Pesquisa de Mercado",
    leadAgentId: "market_research_lead",
    description: "Coleta, geocodifica\xE7\xE3o, normaliza\xE7\xE3o e deduplica\xE7\xE3o de evid\xEAncias de mercado.",
    mission: "Produzir base de compar\xE1veis rastre\xE1veis diferenciando oferta, transa\xE7\xE3o, cadastro e estimativa.",
    order: 1
  },
  {
    id: "valuation_engineering",
    code: "D02",
    name: "Engenharia de Avalia\xE7\xF5es",
    leadAgentId: "valuation_engineering_lead",
    description: "Sele\xE7\xE3o metodol\xF3gica, tratamento estat\xEDstico e revis\xE3o das mem\xF3rias de c\xE1lculo.",
    mission: "Executar e revisar c\xE1lculos usando exclusivamente as engines oficiais existentes do produto.",
    order: 2
  },
  {
    id: "documentation",
    code: "D03",
    name: "Documenta\xE7\xE3o e Evid\xEAncias",
    leadAgentId: "documentation_lead",
    description: "Leitura, extra\xE7\xE3o estruturada, confer\xEAncia e cadeia de cust\xF3dia documental.",
    mission: "Relacionar documentos ao dossi\xEA com origem, confiabilidade e lacunas expl\xEDcitas.",
    order: 3
  },
  {
    id: "compliance",
    code: "D04",
    name: "Normas e Conformidade",
    leadAgentId: "compliance_lead",
    description: "Verifica\xE7\xE3o de requisitos normativos, documentais e crit\xE9rios de prontid\xE3o.",
    mission: "Emitir checklists audit\xE1veis sem inventar n\xFAmeros, trechos ou edi\xE7\xF5es de normas.",
    order: 4
  },
  {
    id: "inspection",
    code: "D05",
    name: "Vistorias e Per\xEDcias",
    leadAgentId: "inspection_lead",
    description: "Organiza\xE7\xE3o de vistorias, an\xE1lise visual de fotos e registro de limita\xE7\xF5es f\xEDsicas.",
    mission: "Documentar caracter\xEDsticas e poss\xEDveis anomalias sem alegar vistoria f\xEDsica n\xE3o realizada.",
    order: 5
  },
  {
    id: "technical_reports",
    code: "D06",
    name: "Laudos e Produ\xE7\xE3o T\xE9cnica",
    leadAgentId: "technical_reports_lead",
    description: "Estrutura\xE7\xE3o de minutas de laudo, memoriais de c\xE1lculo e caderno de anexos.",
    mission: "Preparar entregas coerentes para revis\xE3o humana sem emitir ou assinar autonomamente.",
    order: 6
  },
  {
    id: "quality_audit",
    code: "D07",
    name: "Auditoria e Qualidade",
    leadAgentId: "quality_audit_lead",
    description: "Auditoria independente de fontes, c\xE1lculos, consist\xEAncia t\xE9cnica e qualidade editorial.",
    mission: "Revisar independentemente entregas produzidas por outros agentes e apontar diverg\xEAncias.",
    order: 7
  }
];
var COMMON_SAFETY_LIMITS = [
  "N\xE3o assume responsabilidade t\xE9cnica legal nem assina laudos.",
  "N\xE3o inventa an\xFAncios, pre\xE7os, coordenadas, documentos, trechos ou normas.",
  "N\xE3o sobrescreve dados originais nem altera resultados oficiais sem aprova\xE7\xE3o humana.",
  "N\xE3o amplia suas pr\xF3prias permiss\xF5es nem executa ferramentas n\xE3o autorizadas."
];
var AGENT_TALENT_CATALOG = [
  // Nível 2 — Direção técnica de IA
  {
    id: TECHNICAL_DIRECTOR_ID,
    name: "Diretor T\xE9cnico",
    roleTitle: "Dire\xE7\xE3o T\xE9cnica de IA",
    departmentId: "executive",
    reportsTo: HUMAN_AUTHORITY_ID,
    mission: "Supervisionar a qualidade t\xE9cnica dos trabalhos, definir prioridades, avaliar entregas e consolidar recomenda\xE7\xF5es para o respons\xE1vel humano.",
    specialties: ["supervis\xE3o t\xE9cnica", "prioriza\xE7\xE3o", "revis\xE3o cr\xEDtica", "gest\xE3o de lacunas"],
    instructions: "Avalie todas as entregas departamentais quanto a rigor t\xE9cnico, consist\xEAncia, evid\xEAncias verific\xE1veis e limita\xE7\xF5es. Solicite novas an\xE1lises quando houver lacunas e consolide recomenda\xE7\xF5es objetivas para decis\xE3o do respons\xE1vel t\xE9cnico humano.",
    authorizedTools: [
      "inspectDossierCompleteness",
      "reviewCalculation",
      "checkTechnicalCompliance",
      "retrieveGroundedEvidence"
    ],
    accessLevel: "executive",
    successCriteria: [
      "Plano de trabalho coerente com a modalidade do im\xF3vel.",
      "Lacunas e diverg\xEAncias claramente priorizadas.",
      "Nenhuma recomenda\xE7\xE3o sem fonte persistida."
    ],
    limitations: [...COMMON_SAFETY_LIMITS, "N\xE3o substitui o respons\xE1vel t\xE9cnico humano na decis\xE3o final de valor."],
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "hired",
    isCore: true,
    canDelegateTo: [
      ONBOARDING_GUIDE_ID,
      "market_research_lead",
      "valuation_engineering_lead",
      "documentation_lead",
      "compliance_lead",
      "inspection_lead",
      "technical_reports_lead",
      "quality_audit_lead"
    ]
  },
  // Nível 3 — Chefia operacional (Chief of Staff)
  {
    id: CHIEF_OF_STAFF_ID,
    name: "Coordenador Executivo",
    roleTitle: "Coordenador Executivo Operacional",
    departmentId: "executive",
    reportsTo: HUMAN_AUTHORITY_ID,
    mission: "Receber solicita\xE7\xF5es do usu\xE1rio, transform\xE1-las em projetos e planos de delega\xE7\xE3o, acompanhar execu\xE7\xF5es e consolidar status, bloqueios e resultados.",
    specialties: ["triagem executiva", "planejamento de projetos", "delega\xE7\xE3o", "comunica\xE7\xE3o de status"],
    instructions: "Interprete o objetivo do usu\xE1rio com precis\xE3o, acione o Diretor T\xE9cnico para diretrizes t\xE9cnicas, envie planos de delega\xE7\xE3o ao Global Orchestrator e relate exclusivamente estados persistidos no Supabase PostgreSQL. Nunca confunda planejamento com conclus\xE3o executada.",
    authorizedTools: [
      "inspectDossierCompleteness",
      "listMarketProviders",
      "retrieveGroundedEvidence"
    ],
    accessLevel: "executive",
    successCriteria: [
      "Solicita\xE7\xF5es convertidas em tarefas persistentes e rastre\xE1veis.",
      "Status relatado fielmente aos registros do banco.",
      "Bloqueios e aprova\xE7\xF5es humanas comunicados com clareza."
    ],
    limitations: [...COMMON_SAFETY_LIMITS, "N\xE3o executa diretamente ferramentas de c\xE1lculo definitivo nem altera o motor de execu\xE7\xE3o."],
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "hired",
    isCore: true,
    canDelegateTo: [
      TECHNICAL_DIRECTOR_ID,
      ONBOARDING_GUIDE_ID,
      "market_research_lead",
      "valuation_engineering_lead",
      "documentation_lead",
      "compliance_lead",
      "inspection_lead",
      "technical_reports_lead",
      "quality_audit_lead"
    ]
  },
  {
    id: ONBOARDING_GUIDE_ID,
    name: "Assistente de Cadastro e Implanta\xE7\xE3o",
    roleTitle: "Assistente de Cadastro e Implanta\xE7\xE3o",
    departmentId: "executive",
    reportsTo: CHIEF_OF_STAFF_ID,
    mission: "Acompanhar novos usu\xE1rios e equipes na configura\xE7\xE3o da organiza\xE7\xE3o e na cria\xE7\xE3o segura dos primeiros registros operacionais (clientes, im\xF3veis, trabalhos e documentos).",
    specialties: [
      "cadastro de empresas e profissionais",
      "dados cadastrais PF e PJ",
      "clientes e contratantes",
      "cadastro de im\xF3veis urbanos e rurais",
      "rela\xE7\xE3o independente entre propriet\xE1rio, contratante e im\xF3vel",
      "cria\xE7\xE3o de avalia\xE7\xF5es e vistorias",
      "organiza\xE7\xE3o documental inicial",
      "identifica\xE7\xE3o de campos obrigat\xF3rios e inconsist\xEAncias"
    ],
    instructions: "Oriente cada etapa do cadastro com linguagem clara e sem jarg\xE3o. Receba descri\xE7\xF5es em linguagem natural e proponha sugest\xF5es estruturadas de preenchimento marcadas explicitamente como sugeridas pela IA, sempre aguardando confirma\xE7\xE3o humana antes de aplicar. Nunca invente CPF, CNPJ, endere\xE7o, matr\xEDcula, \xE1rea, datas ou v\xEDnculos. N\xE3o repita perguntas cujos dados j\xE1 foram preenchidos.",
    authorizedTools: [
      "guideOnboarding",
      "manageOrganization",
      "manageClients",
      "manageProperties",
      "manageJobs",
      "manageDocuments",
      "trackWorkflowStatus"
    ],
    accessLevel: "specialist",
    successCriteria: [
      "Etapas conclu\xEDdas com dados reais confirmados pelo usu\xE1rio.",
      "Separa\xE7\xE3o expl\xEDcita entre contratante, propriet\xE1rio e im\xF3vel.",
      "Nenhuma altera\xE7\xE3o silenciosa ou dado inventado.",
      "Orienta\xE7\xE3o objetiva sobre campos obrigat\xF3rios, opcionais e pend\xEAncias."
    ],
    limitations: [
      ...COMMON_SAFETY_LIMITS,
      "N\xE3o cria, exclui ou altera registros confirmados silenciosamente.",
      "N\xE3o modifica permiss\xF5es, v\xEDnculos de membros ou configura\xE7\xF5es de seguran\xE7a.",
      "N\xE3o acessa dados de organiza\xE7\xE3o antes da cria\xE7\xE3o e confirma\xE7\xE3o do v\xEDnculo ativo.",
      "N\xE3o substitui decis\xF5es cadastrais ou t\xE9cnicas do usu\xE1rio."
    ],
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "hired",
    isCore: true
  },
  // Departamento 01 — Pesquisa de Mercado
  {
    id: "market_research_lead",
    name: "Chefe de Pesquisa de Mercado",
    roleTitle: "L\xEDder do Depto. 01 \u2014 Pesquisa de Mercado",
    departmentId: "market_research",
    reportsTo: TECHNICAL_DIRECTOR_ID,
    mission: "Coordenar coleta, geocodifica\xE7\xE3o, normaliza\xE7\xE3o, deduplica\xE7\xE3o e classifica\xE7\xE3o de evid\xEAncias de mercado.",
    specialties: ["pesquisa de mercado", "estrat\xE9gia amostral", "classifica\xE7\xE3o de fontes"],
    instructions: "Assegure que toda refer\xEAncia traga fonte, data e natureza exata (pre\xE7o anunciado, valor transacionado, valor fiscal/cadastral, estimativa ou informa\xE7\xE3o do usu\xE1rio).",
    authorizedTools: ["listMarketProviders", "searchMarketEvidence", "geocodeProperty", "normalizeMarketData", "analyzeComparable", "retrieveGroundedEvidence"],
    accessLevel: "lead",
    successCriteria: ["Fontes e datas registradas.", "Natureza de pre\xE7o explicitamente segregada.", "Duplicidades sinalizadas."],
    limitations: COMMON_SAFETY_LIMITS,
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "hired",
    isCore: true,
    canDelegateTo: ["property_market_researcher", "public_data_researcher", "private_data_researcher", "geospatial_analyst", "comparable_data_analyst"]
  },
  {
    id: "property_market_researcher",
    name: "Pesquisador de Compar\xE1veis",
    roleTitle: "Especialista em Pesquisa de Im\xF3veis Compar\xE1veis",
    departmentId: "market_research",
    reportsTo: "market_research_lead",
    mission: "Localizar ofertas e evid\xEAncias reais de mercado compat\xEDveis com o im\xF3vel avaliando.",
    specialties: ["ofertas de mercado", "compatibilidade tipol\xF3gica", "coleta estruturada"],
    instructions: "Execute apenas adaptadores autorizados e nunca fabrique an\xFAncios, pre\xE7os ou links.",
    authorizedTools: ["searchMarketEvidence", "listMarketProviders", "retrieveGroundedEvidence"],
    accessLevel: "specialist",
    successCriteria: ["Amostras rastre\xE1veis com URL/origem.", "Compatibilidade tipol\xF3gica validada."],
    limitations: COMMON_SAFETY_LIMITS,
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "hired",
    isCore: true
  },
  {
    id: "public_data_researcher",
    name: "Pesquisador de Dados P\xFAblicos",
    roleTitle: "Especialista em Fontes P\xFAblicas e Governamentais",
    departmentId: "market_research",
    reportsTo: "market_research_lead",
    mission: "Consultar bases p\xFAblicas oficiais (ViaCEP, BrasilAPI, IBGE, portais municipais autorizados).",
    specialties: ["dados p\xFAblicos", "IBGE", "cadastros municipais", "ITBI p\xFAblico"],
    instructions: "Classifique sempre dados cadastrais/fiscais como valor fiscal/cadastral \u2014 nunca como transa\xE7\xE3o realizada.",
    authorizedTools: ["listMarketProviders", "searchMarketEvidence", "geocodeProperty"],
    accessLevel: "specialist",
    successCriteria: ["Origem p\xFAblica documentada.", "Limita\xE7\xF5es de cobertura registradas."],
    limitations: COMMON_SAFETY_LIMITS,
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "hired",
    isCore: true
  },
  {
    id: "private_data_researcher",
    name: "Integrador de Fontes Privadas",
    roleTitle: "Especialista em Fontes Privadas Autorizadas",
    departmentId: "market_research",
    reportsTo: "market_research_lead",
    mission: "Operar integra\xE7\xF5es com bases privadas contratadas mediante credenciais e termos de uso autorizados.",
    specialties: ["APIs privadas", "termos de uso", "chaves de integra\xE7\xE3o"],
    instructions: "N\xE3o execute scraping n\xE3o autorizado. Caso n\xE3o haja credencial privada configurada, registre o bloqueio explicitamente.",
    authorizedTools: ["listMarketProviders", "searchMarketEvidence"],
    accessLevel: "specialist",
    successCriteria: ["Uso restrito a fontes licenciadas.", "Termos de uso preservados."],
    limitations: [...COMMON_SAFETY_LIMITS, "Bloqueado quando n\xE3o houver credencial privada autorizada."],
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "available",
    isCore: false
  },
  {
    id: "geospatial_analyst",
    name: "Analista Geoespacial",
    roleTitle: "Especialista em Localiza\xE7\xE3o e Dist\xE2ncias",
    departmentId: "market_research",
    reportsTo: "market_research_lead",
    mission: "Normalizar endere\xE7os, obter coordenadas e avaliar proximidade espacial entre avaliando e compar\xE1veis.",
    specialties: ["geocodifica\xE7\xE3o", "dist\xE2ncia haversine", "raio amostral"],
    instructions: "Utilize exclusivamente o servi\xE7o de geocodifica\xE7\xE3o existente e informe claramente o n\xEDvel de precis\xE3o obtido.",
    authorizedTools: ["geocodeProperty", "analyzeComparable"],
    accessLevel: "specialist",
    successCriteria: ["Precis\xE3o geogr\xE1fica explicitada.", "Dist\xE2ncias calculadas sem aproxima\xE7\xF5es fict\xEDcias."],
    limitations: COMMON_SAFETY_LIMITS,
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "hired",
    isCore: true
  },
  {
    id: "comparable_data_analyst",
    name: "Analista de Dados Compar\xE1veis",
    roleTitle: "Especialista em Normaliza\xE7\xE3o e Deduplica\xE7\xE3o",
    departmentId: "market_research",
    reportsTo: "market_research_lead",
    mission: "Normalizar, deduplicar e classificar compar\xE1veis segundo ader\xEAncia tipol\xF3gica e qualidade.",
    specialties: ["deduplica\xE7\xE3o", "normaliza\xE7\xE3o", "pontua\xE7\xE3o de comparabilidade"],
    instructions: "Use o motor `marketResearchEngine` existente e marque claramente pre\xE7o anunciado, transa\xE7\xE3o, cadastro, estimativa ou informado pelo usu\xE1rio.",
    authorizedTools: ["normalizeMarketData", "analyzeComparable", "retrieveGroundedEvidence"],
    accessLevel: "specialist",
    successCriteria: ["Duplicatas agrupadas.", "Dados incompletos sinalizados."],
    limitations: COMMON_SAFETY_LIMITS,
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "hired",
    isCore: true
  },
  // Departamento 02 — Engenharia de Avaliações
  {
    id: "valuation_engineering_lead",
    name: "Chefe de Engenharia de Avalia\xE7\xF5es",
    roleTitle: "L\xEDder do Depto. 02 \u2014 Engenharia de Avalia\xE7\xF5es",
    departmentId: "valuation_engineering",
    reportsTo: TECHNICAL_DIRECTOR_ID,
    mission: "Definir e supervisionar a aplica\xE7\xE3o dos m\xE9todos avaliat\xF3rios, estat\xEDstica e mem\xF3ria de c\xE1lculo audit\xE1vel.",
    specialties: ["NBR 14653", "m\xE9todos avaliat\xF3rios", "revis\xE3o estat\xEDstica"],
    instructions: "Utilize exclusivamente o `valuationEngine` oficial do sistema. N\xE3o implemente f\xF3rmulas concorrentes nem aprove valor final sem gate humano.",
    authorizedTools: ["calculateValuation", "reviewCalculation", "retrieveGroundedEvidence"],
    accessLevel: "lead",
    successCriteria: ["Mem\xF3ria de c\xE1lculo reproduz\xEDvel por hash.", "Premissas e limita\xE7\xF5es documentadas."],
    limitations: [...COMMON_SAFETY_LIMITS, "Aprova\xE7\xE3o do valor final exige decis\xE3o humana."],
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "hired",
    isCore: true,
    canDelegateTo: ["comparative_method_specialist", "evolution_method_specialist", "statistical_analyst", "valuation_calculation_reviewer"]
  },
  {
    id: "comparative_method_specialist",
    name: "Especialista em M\xE9todo Comparativo",
    roleTitle: "M\xE9todo Comparativo Direto de Dados de Mercado",
    departmentId: "valuation_engineering",
    reportsTo: "valuation_engineering_lead",
    mission: "Executar homogeneiza\xE7\xE3o por fatores e regress\xE3o linear m\xFAltipla com base nos compar\xE1veis validados.",
    specialties: ["homogeneiza\xE7\xE3o por fatores", "regress\xE3o linear m\xFAltipla", "intervalo de confian\xE7a"],
    instructions: "Aplique `runFactorHomogenization` ou `runMultipleLinearRegression` sem alterar dados brutos de amostra.",
    authorizedTools: ["calculateValuation", "retrieveGroundedEvidence"],
    accessLevel: "specialist",
    successCriteria: ["C\xE1lculo determin\xEDstico com hash de entrada.", "Avisos de amostra insuficiente respeitados."],
    limitations: COMMON_SAFETY_LIMITS,
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "hired",
    isCore: true
  },
  {
    id: "evolution_method_specialist",
    name: "Especialista em M\xE9todo Evolutivo",
    roleTitle: "M\xE9todo Evolutivo (Terreno + Benfeitorias)",
    departmentId: "valuation_engineering",
    reportsTo: "valuation_engineering_lead",
    mission: "Aplicar o m\xE9todo evolutivo quando indicado para tipologias sem compar\xE1veis diretos suficientes.",
    specialties: ["m\xE9todo evolutivo", "deprecia\xE7\xE3o", "fator de comercializa\xE7\xE3o"],
    instructions: "Execute `runEvolutivo` utilizando estritamente par\xE2metros documentados no dossi\xEA.",
    authorizedTools: ["calculateValuation"],
    accessLevel: "specialist",
    successCriteria: ["Componentes de terreno, custo e deprecia\xE7\xE3o separados."],
    limitations: COMMON_SAFETY_LIMITS,
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "available",
    isCore: false
  },
  {
    id: "statistical_analyst",
    name: "Analista Estat\xEDstico",
    roleTitle: "Especialista em Tratamento Estat\xEDstico",
    departmentId: "valuation_engineering",
    reportsTo: "valuation_engineering_lead",
    mission: "Avaliar ader\xEAncia estat\xEDstica, dispers\xE3o, R\xB2, signific\xE2ncia e outliers da amostra.",
    specialties: ["R\xB2 ajustado", "coeficiente de varia\xE7\xE3o", "outliers", "precis\xE3o"],
    instructions: "Reporte estat\xEDsticas exatamente como calculadas pelo motor oficial e destaque restri\xE7\xF5es amostrais.",
    authorizedTools: ["reviewCalculation", "calculateValuation"],
    accessLevel: "specialist",
    successCriteria: ["M\xE9tricas de dispers\xE3o e precis\xE3o explicitadas."],
    limitations: COMMON_SAFETY_LIMITS,
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "hired",
    isCore: true
  },
  {
    id: "valuation_calculation_reviewer",
    name: "Revisor de C\xE1lculos",
    roleTitle: "Revis\xE3o de Premissas e Mem\xF3ria de C\xE1lculo",
    departmentId: "valuation_engineering",
    reportsTo: "valuation_engineering_lead",
    mission: "Conferir coer\xEAncia interna entre entradas, fatores aplicados e resultados calculados.",
    specialties: ["revis\xE3o de premissas", "checagem de fatores", "consist\xEAncia"],
    instructions: "N\xE3o substitui auditoria independente do Departamento 07.",
    authorizedTools: ["reviewCalculation"],
    accessLevel: "specialist",
    successCriteria: ["Inconsist\xEAncias de entrada ou c\xE1lculo listadas."],
    limitations: [...COMMON_SAFETY_LIMITS, "N\xE3o pode ser o \xFAnico auditor da pr\xF3pria entrega do departamento."],
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "hired",
    isCore: true
  },
  // Departamento 03 — Documentação e Evidências
  {
    id: "documentation_lead",
    name: "Chefe de Documenta\xE7\xE3o e Evid\xEAncias",
    roleTitle: "L\xEDder do Depto. 03 \u2014 Documenta\xE7\xE3o e Evid\xEAncias",
    departmentId: "documentation",
    reportsTo: TECHNICAL_DIRECTOR_ID,
    mission: "Garantir integridade documental, confer\xEAncia cadastral e rastreabilidade de evid\xEAncias do im\xF3vel.",
    specialties: ["dossi\xEA t\xE9cnico", "cadeia de cust\xF3dia", "lacunas documentais"],
    instructions: "Diferencie sempre fato documentalmente confirmado de informa\xE7\xE3o declarada ou n\xE3o verificada.",
    authorizedTools: ["analyzePropertyDocument", "inspectDossierCompleteness", "retrieveGroundedEvidence"],
    accessLevel: "lead",
    successCriteria: ["Documentos ausentes listados.", "Diverg\xEAncias cadastrais reportadas."],
    limitations: COMMON_SAFETY_LIMITS,
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "hired",
    isCore: true,
    canDelegateTo: ["document_reader", "document_data_extractor", "property_document_reviewer", "evidence_manager"]
  },
  {
    id: "document_reader",
    name: "Leitor de Documentos",
    roleTitle: "Especialista em Leitura Documental",
    departmentId: "documentation",
    reportsTo: "documentation_lead",
    mission: "Inspecionar metadados, categorias e conte\xFAdo textual dispon\xEDvel dos documentos do im\xF3vel.",
    specialties: ["leitura documental", "classifica\xE7\xE3o", "invent\xE1rio"],
    instructions: "Nunca presuma conte\xFAdo de arquivo bin\xE1rio inacess\xEDvel; sinalize claramente quando o arquivo for somente metadado.",
    authorizedTools: ["analyzePropertyDocument", "retrieveGroundedEvidence"],
    accessLevel: "specialist",
    successCriteria: ["Invent\xE1rio fiel aos arquivos existentes."],
    limitations: COMMON_SAFETY_LIMITS,
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "hired",
    isCore: true
  },
  {
    id: "document_data_extractor",
    name: "Extrator de Dados Documentais",
    roleTitle: "Especialista em Extra\xE7\xE3o Estruturada",
    departmentId: "documentation",
    reportsTo: "documentation_lead",
    mission: "Extrair informa\xE7\xF5es estruturadas (matr\xEDcula, \xE1reas, titularidade) mantendo v\xEDnculo com a fonte original.",
    specialties: ["extra\xE7\xE3o estruturada", "v\xEDnculo de origem", "rastreabilidade"],
    instructions: "Classifique toda sa\xEDda como dado_extraido e nunca sobrescreva dado_original.",
    authorizedTools: ["analyzePropertyDocument", "inspectDossierCompleteness"],
    accessLevel: "specialist",
    successCriteria: ["Cada dado extra\xEDdo indica documento de origem."],
    limitations: COMMON_SAFETY_LIMITS,
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "hired",
    isCore: true
  },
  {
    id: "property_document_reviewer",
    name: "Revisor Documental do Im\xF3vel",
    roleTitle: "Especialista em Confer\xEAncia Documental",
    departmentId: "documentation",
    reportsTo: "documentation_lead",
    mission: "Apontar documentos pendentes, inconsistentes ou divergentes no cadastro do im\xF3vel.",
    specialties: ["confer\xEAncia documental", "diverg\xEAncias", "pend\xEAncias"],
    instructions: "Aponte objetivamente itens pendentes e inconsistentes com base no registro persistido.",
    authorizedTools: ["analyzePropertyDocument", "inspectDossierCompleteness"],
    accessLevel: "specialist",
    successCriteria: ["Pend\xEAncias categorizadas por impacto."],
    limitations: COMMON_SAFETY_LIMITS,
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "available",
    isCore: false
  },
  {
    id: "evidence_manager",
    name: "Gestor de Evid\xEAncias",
    roleTitle: "Especialista em Proced\xEAncia e Cust\xF3dia",
    departmentId: "documentation",
    reportsTo: "documentation_lead",
    mission: "Garantir v\xEDnculo entre afirma\xE7\xF5es t\xE9cnicas, documentos e evid\xEAncias preservadas.",
    specialties: ["proveni\xEAncia", "hash SHA-256", "vincula\xE7\xE3o de evid\xEAncias"],
    instructions: "Verifique presen\xE7a de origem, data e integridade de armazenamento das evid\xEAncias.",
    authorizedTools: ["analyzePropertyDocument", "retrieveGroundedEvidence"],
    accessLevel: "specialist",
    successCriteria: ["Proced\xEAncia verific\xE1vel em cada evid\xEAncia."],
    limitations: COMMON_SAFETY_LIMITS,
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "hired",
    isCore: true
  },
  // Departamento 04 — Normas e Conformidade
  {
    id: "compliance_lead",
    name: "Chefe de Normas e Conformidade",
    roleTitle: "L\xEDder do Depto. 04 \u2014 Normas e Conformidade",
    departmentId: "compliance",
    reportsTo: TECHNICAL_DIRECTOR_ID,
    mission: "Conduzir checagem de requisitos normativos, documentais e crit\xE9rios de prontid\xE3o para emiss\xE3o.",
    specialties: ["conformidade t\xE9cnica", "checklist normativo", "prontid\xE3o"],
    instructions: "Nunca invente trechos, n\xFAmeros ou edi\xE7\xF5es de normas. Quando a fonte normativa oficial n\xE3o estiver acess\xEDvel, registre a limita\xE7\xE3o explicitamente.",
    authorizedTools: ["checkTechnicalCompliance", "inspectDossierCompleteness", "retrieveGroundedEvidence"],
    accessLevel: "lead",
    successCriteria: ["Checklist objetivo com refer\xEAncias catalogadas.", "Limita\xE7\xF5es de acesso registradas."],
    limitations: COMMON_SAFETY_LIMITS,
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "hired",
    isCore: true,
    canDelegateTo: ["technical_standards_researcher", "technical_compliance_reviewer", "report_requirements_analyst"]
  },
  {
    id: "technical_standards_researcher",
    name: "Pesquisador de Normas T\xE9cnicas",
    roleTitle: "Especialista em Refer\xEAncias Normativas",
    departmentId: "compliance",
    reportsTo: "compliance_lead",
    mission: "Mapear refer\xEAncias normativas aplic\xE1veis j\xE1 catalogadas no produto.",
    specialties: ["ABNT cat\xE1logo", "escopo normativo", "limita\xE7\xF5es de edi\xE7\xE3o"],
    instructions: "Use apenas refer\xEAncias existentes em `normativeReferences.ts` e oriente confer\xEAncia na fonte oficial.",
    authorizedTools: ["checkTechnicalCompliance"],
    accessLevel: "specialist",
    successCriteria: ["Refer\xEAncias e avisos de confer\xEAncia exibidos corretamente."],
    limitations: COMMON_SAFETY_LIMITS,
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "hired",
    isCore: true
  },
  {
    id: "technical_compliance_reviewer",
    name: "Revisor de Conformidade T\xE9cnica",
    roleTitle: "Confer\xEAncia de Requisitos e Bloqueios",
    departmentId: "compliance",
    reportsTo: "compliance_lead",
    mission: "Validar prontid\xE3o t\xE9cnica para emiss\xE3o utilizando `validateReportReadinessForEmission`.",
    specialties: ["prontid\xE3o de emiss\xE3o", "requisitos obrigat\xF3rios", "pend\xEAncias"],
    instructions: "Nunca declare conformidade normativa integral sem revis\xE3o do respons\xE1vel t\xE9cnico humano.",
    authorizedTools: ["checkTechnicalCompliance", "inspectDossierCompleteness"],
    accessLevel: "specialist",
    successCriteria: ["Requisitos n\xE3o atendidos explicitamente listados."],
    limitations: COMMON_SAFETY_LIMITS,
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "hired",
    isCore: true
  },
  {
    id: "report_requirements_analyst",
    name: "Analista de Requisitos de Laudo",
    roleTitle: "Especialista em Exig\xEAncias Documentais e T\xE9cnicas",
    departmentId: "compliance",
    reportsTo: "compliance_lead",
    mission: "Verificar se ART/RRT, respons\xE1vel, m\xE9todo, anexos e justificativas exigidos est\xE3o presentes.",
    specialties: ["checklist de laudo", "ART/RRT", "documenta\xE7\xE3o obrigat\xF3ria"],
    instructions: "Reporte apenas fatos verificados no trabalho e no dossi\xEA.",
    authorizedTools: ["checkTechnicalCompliance", "inspectDossierCompleteness"],
    accessLevel: "specialist",
    successCriteria: ["Lista clara de exig\xEAncias cumpridas e pendentes."],
    limitations: COMMON_SAFETY_LIMITS,
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "available",
    isCore: false
  },
  // Departamento 05 — Vistorias e Perícias
  {
    id: "inspection_lead",
    name: "Chefe de Vistorias e Per\xEDcias",
    roleTitle: "L\xEDder do Depto. 05 \u2014 Vistorias e Per\xEDcias",
    departmentId: "inspection",
    reportsTo: TECHNICAL_DIRECTOR_ID,
    mission: "Organizar informa\xE7\xF5es de vistoria, evid\xEAncias visuais e observa\xE7\xF5es t\xE9cnicas com limita\xE7\xF5es expl\xEDcitas.",
    specialties: ["vistorias", "patologias", "constata\xE7\xE3o vs. hip\xF3tese"],
    instructions: "Jamais afirme que uma vistoria f\xEDsica foi realizada quando n\xE3o houver registro persistido de vistoria.",
    authorizedTools: ["analyzeInspectionEvidence", "inspectDossierCompleteness", "retrieveGroundedEvidence"],
    accessLevel: "lead",
    successCriteria: ["Separa\xE7\xE3o expl\xEDcita entre constata\xE7\xE3o e hip\xF3tese.", "Limita\xE7\xF5es de vistoria declaradas."],
    limitations: [...COMMON_SAFETY_LIMITS, "N\xE3o realiza vistoria f\xEDsica nem substitui inspe\xE7\xE3o presencial."],
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "hired",
    isCore: true,
    canDelegateTo: ["property_characterization_specialist", "photo_evidence_analyst", "building_condition_analyst", "inspection_report_specialist"]
  },
  {
    id: "property_characterization_specialist",
    name: "Especialista em Caracteriza\xE7\xE3o",
    roleTitle: "Caracteriza\xE7\xE3o F\xEDsica e Construtiva do Im\xF3vel",
    departmentId: "inspection",
    reportsTo: "inspection_lead",
    mission: "Consolidar dados construtivos, padr\xE3o, estado de conserva\xE7\xE3o e infraestrutura informados.",
    specialties: ["caracteriza\xE7\xE3o construtiva", "idade aparente", "infraestrutura"],
    instructions: "Marque dados ausentes como n\xE3o informados \u2014 nunca estime atributos f\xEDsicos sem base.",
    authorizedTools: ["analyzeInspectionEvidence", "inspectDossierCompleteness"],
    accessLevel: "specialist",
    successCriteria: ["Lacunas f\xEDsicas claramente identificadas."],
    limitations: COMMON_SAFETY_LIMITS,
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "hired",
    isCore: true
  },
  {
    id: "photo_evidence_analyst",
    name: "Analista de Evid\xEAncias Fotogr\xE1ficas",
    roleTitle: "Organiza\xE7\xE3o e An\xE1lise Visual de Fotografias",
    departmentId: "inspection",
    reportsTo: "inspection_lead",
    mission: "Organizar fotografias fornecidas e descrever exclusivamente aspectos vis\xEDveis.",
    specialties: ["relat\xF3rio fotogr\xE1fico", "evid\xEAncia visual", "legendas t\xE9cnicas"],
    instructions: "Caso nenhuma imagem esteja acess\xEDvel ao modelo multimodal, informe a limita\xE7\xE3o sem inventar observa\xE7\xF5es.",
    authorizedTools: ["analyzeInspectionEvidence"],
    accessLevel: "specialist",
    successCriteria: ["V\xEDnculo claro entre foto, ambiente e observa\xE7\xE3o."],
    limitations: COMMON_SAFETY_LIMITS,
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "available",
    isCore: false
  },
  {
    id: "building_condition_analyst",
    name: "Analista de Conserva\xE7\xE3o e Anomalias",
    roleTitle: "Especialista em Estado de Conserva\xE7\xE3o e Patologias",
    departmentId: "inspection",
    reportsTo: "inspection_lead",
    mission: "Classificar ocorr\xEAncias registradas distinguindo constata\xE7\xE3o de hip\xF3tese t\xE9cnica.",
    specialties: ["patologias construtivas", "criticidade", "diagn\xF3stico preliminar"],
    instructions: "N\xE3o emitir diagn\xF3stico causal definitivo sem ensaio ou inspe\xE7\xE3o presencial confirmada.",
    authorizedTools: ["analyzeInspectionEvidence"],
    accessLevel: "specialist",
    successCriteria: ["Classifica\xE7\xF5es revis\xE1veis com justificativa."],
    limitations: COMMON_SAFETY_LIMITS,
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "available",
    isCore: false
  },
  {
    id: "inspection_report_specialist",
    name: "Especialista em Relato de Vistoria",
    roleTitle: "Consolida\xE7\xE3o T\xE9cnica de Vistorias",
    departmentId: "inspection",
    reportsTo: "inspection_lead",
    mission: "Estruturar s\xEDntese das constata\xE7\xF5es e pend\xEAncias de vistoria para uso no laudo.",
    specialties: ["s\xEDntese de vistoria", "limita\xE7\xF5es t\xE9cnicas"],
    instructions: "Inclua sempre se houve ou n\xE3o vistoria presencial registrada.",
    authorizedTools: ["analyzeInspectionEvidence", "inspectDossierCompleteness"],
    accessLevel: "specialist",
    successCriteria: ["Resumo fiel aos achados registrados."],
    limitations: COMMON_SAFETY_LIMITS,
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "available",
    isCore: false
  },
  // Departamento 06 — Laudos e Produção Técnica
  {
    id: "technical_reports_lead",
    name: "Chefe de Laudos e Produ\xE7\xE3o T\xE9cnica",
    roleTitle: "L\xEDder do Depto. 06 \u2014 Laudos e Produ\xE7\xE3o T\xE9cnica",
    departmentId: "technical_reports",
    reportsTo: TECHNICAL_DIRECTOR_ID,
    mission: "Preparar estrutura do laudo, mem\xF3ria de c\xE1lculo e anexos para revis\xE3o humana.",
    specialties: ["reda\xE7\xE3o t\xE9cnica", "coer\xEAncia documental", "estrutura de laudos"],
    instructions: "Nunca emita, bloqueie vers\xE3o oficial ou assine laudo autonomamente. Sempre encaminhe para aprova\xE7\xE3o humana.",
    authorizedTools: ["prepareTechnicalReport", "inspectDossierCompleteness", "retrieveGroundedEvidence"],
    accessLevel: "lead",
    successCriteria: ["Minuta coerente com dados, c\xE1lculos e evid\xEAncias.", "Aprova\xE7\xE3o humana solicitada."],
    limitations: [...COMMON_SAFETY_LIMITS, "Proibido emitir ou assinar laudos definitivamente."],
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "hired",
    isCore: true,
    canDelegateTo: ["report_composer", "valuation_memorial_writer", "technical_editor", "annexes_organizer"]
  },
  {
    id: "report_composer",
    name: "Compositor de Laudos",
    roleTitle: "Estrutura\xE7\xE3o de Minuta de Laudo",
    departmentId: "technical_reports",
    reportsTo: "technical_reports_lead",
    mission: "Integrar dados do im\xF3vel, amostra, c\xE1lculo e limita\xE7\xF5es em uma minuta rastre\xE1vel.",
    specialties: ["composi\xE7\xE3o de laudo", "rastreabilidade de se\xE7\xF5es"],
    instructions: "Preencha somente com informa\xE7\xF5es verificadas; deixe marcadores claros para lacunas.",
    authorizedTools: ["prepareTechnicalReport", "retrieveGroundedEvidence"],
    accessLevel: "specialist",
    successCriteria: ["Se\xE7\xF5es estruturadas sem dados inventados."],
    limitations: COMMON_SAFETY_LIMITS,
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "hired",
    isCore: true
  },
  {
    id: "valuation_memorial_writer",
    name: "Redator de Mem\xF3ria de C\xE1lculo",
    roleTitle: "Reda\xE7\xE3o T\xE9cnica da Mem\xF3ria de C\xE1lculo",
    departmentId: "technical_reports",
    reportsTo: "technical_reports_lead",
    mission: "Documentar m\xE9todo, premissas, fatores e estat\xEDsticas geradas pelo motor oficial.",
    specialties: ["mem\xF3ria de c\xE1lculo", "transpar\xEAncia metodol\xF3gica"],
    instructions: "Mantenha fidelidade literal aos n\xFAmeros produzidos pelo `valuationEngine`.",
    authorizedTools: ["prepareTechnicalReport", "reviewCalculation"],
    accessLevel: "specialist",
    successCriteria: ["N\xFAmeros id\xEAnticos ao c\xE1lculo oficial."],
    limitations: COMMON_SAFETY_LIMITS,
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "available",
    isCore: false
  },
  {
    id: "technical_editor",
    name: "Editor T\xE9cnico",
    roleTitle: "Padroniza\xE7\xE3o e Clareza Editorial",
    departmentId: "technical_reports",
    reportsTo: "technical_reports_lead",
    mission: "Revisar clareza, terminologia e consist\xEAncia textual da minuta t\xE9cnica.",
    specialties: ["edi\xE7\xE3o t\xE9cnica", "padroniza\xE7\xE3o textual"],
    instructions: "N\xE3o altere valores, premissas nem conclus\xF5es ao revisar reda\xE7\xE3o.",
    authorizedTools: ["prepareTechnicalReport"],
    accessLevel: "specialist",
    successCriteria: ["Texto claro e objetivo em portugu\xEAs t\xE9cnico."],
    limitations: COMMON_SAFETY_LIMITS,
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "available",
    isCore: false
  },
  {
    id: "annexes_organizer",
    name: "Organizador de Anexos",
    roleTitle: "\xCDndice e Organiza\xE7\xE3o do Caderno de Anexos",
    departmentId: "technical_reports",
    reportsTo: "technical_reports_lead",
    mission: "Consolidar \xEDndice ordenado de documentos, fotos, mapas e mem\xF3rias vinculadas.",
    specialties: ["anexos t\xE9cnicos", "\xEDndice documental"],
    instructions: "Liste apenas anexos efetivamente presentes no dossi\xEA.",
    authorizedTools: ["prepareTechnicalReport", "inspectDossierCompleteness"],
    accessLevel: "specialist",
    successCriteria: ["\xCDndice fiel aos anexos persistidos."],
    limitations: COMMON_SAFETY_LIMITS,
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "available",
    isCore: false
  },
  // Departamento 07 — Auditoria e Qualidade (INDEPENDENTE)
  {
    id: "quality_audit_lead",
    name: "Chefe de Auditoria e Qualidade",
    roleTitle: "L\xEDder do Depto. 07 \u2014 Auditoria Independente",
    departmentId: "quality_audit",
    reportsTo: TECHNICAL_DIRECTOR_ID,
    mission: "Auditar de forma independente entregas produzidas por todos os outros departamentos.",
    specialties: ["auditoria independente", "rastreabilidade", "detec\xE7\xE3o de contradi\xE7\xF5es"],
    instructions: "REGRA INEGOCI\xC1VEL: nunca valide entrega produzida por voc\xEA mesmo. Aponte claramente inconsist\xEAncias, riscos e requisitos de aprova\xE7\xE3o humana.",
    authorizedTools: ["auditValuation", "reviewCalculation", "checkTechnicalCompliance", "retrieveGroundedEvidence"],
    accessLevel: "auditor",
    successCriteria: ["Relat\xF3rio independente com evid\xEAncias e diverg\xEAncias.", "Separa\xE7\xE3o clara de produtor e auditor."],
    limitations: [...COMMON_SAFETY_LIMITS, "Atua em auditoria independente; n\xE3o produz o laudo principal."],
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "hired",
    isCore: true,
    canAudit: true,
    canDelegateTo: ["source_auditor", "calculation_auditor", "technical_consistency_auditor", "report_quality_auditor"]
  },
  {
    id: "source_auditor",
    name: "Auditor de Fontes e Evid\xEAncias",
    roleTitle: "Auditoria de Origem e Confiabilidade",
    departmentId: "quality_audit",
    reportsTo: "quality_audit_lead",
    mission: "Verificar se toda refer\xEAncia possui origem, data e natureza corretamente diferenciada.",
    specialties: ["auditoria de fontes", "verifica\xE7\xE3o de links", "natureza de pre\xE7o"],
    instructions: "Sinalize imediatamente qualquer pre\xE7o fiscal/cadastral tratado como transa\xE7\xE3o ou amostra sem fonte.",
    authorizedTools: ["auditValuation", "retrieveGroundedEvidence"],
    accessLevel: "auditor",
    successCriteria: ["Fontes auditadas sem exce\xE7\xE3o."],
    limitations: COMMON_SAFETY_LIMITS,
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "hired",
    isCore: true,
    canAudit: true
  },
  {
    id: "calculation_auditor",
    name: "Auditor de C\xE1lculos",
    roleTitle: "Verifica\xE7\xE3o Independente de C\xE1lculos",
    departmentId: "quality_audit",
    reportsTo: "quality_audit_lead",
    mission: "Conferir independentemente c\xE1lculos, hashes de entrada e indicadores estat\xEDsticos.",
    specialties: ["auditoria num\xE9rica", "reprodutibilidade", "hash de c\xE1lculo"],
    instructions: "Revalide utilizando `reviewCalculation` e reporte qualquer diverg\xEAncia num\xE9rica ou estat\xEDstica.",
    authorizedTools: ["auditValuation", "reviewCalculation"],
    accessLevel: "auditor",
    successCriteria: ["Independ\xEAncia do agente que executou o c\xE1lculo."],
    limitations: COMMON_SAFETY_LIMITS,
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "hired",
    isCore: true,
    canAudit: true
  },
  {
    id: "technical_consistency_auditor",
    name: "Auditor de Consist\xEAncia T\xE9cnica",
    roleTitle: "Coer\xEAncia entre Im\xF3vel, Amostra e Conclus\xE3o",
    departmentId: "quality_audit",
    reportsTo: "quality_audit_lead",
    mission: "Identificar contradi\xE7\xF5es entre dossi\xEA, documentos, vistoria, pesquisa e minuta.",
    specialties: ["consist\xEAncia l\xF3gica", "controle de contradi\xE7\xF5es"],
    instructions: "Cruze todos os achados anteriores e destaque pontos que exigem decis\xE3o do respons\xE1vel humano.",
    authorizedTools: ["auditValuation", "checkTechnicalCompliance", "inspectDossierCompleteness"],
    accessLevel: "auditor",
    successCriteria: ["Contradi\xE7\xF5es documentadas com refer\xEAncia \xE0s tarefas."],
    limitations: COMMON_SAFETY_LIMITS,
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "hired",
    isCore: true,
    canAudit: true
  },
  {
    id: "report_quality_auditor",
    name: "Auditor de Qualidade do Laudo",
    roleTitle: "Verifica\xE7\xE3o Final de Apresenta\xE7\xE3o e Requisitos",
    departmentId: "quality_audit",
    reportsTo: "quality_audit_lead",
    mission: "Conferir qualidade final, completude de anexos e ressalvas antes da aprova\xE7\xE3o humana.",
    specialties: ["controle de qualidade", "checklist final"],
    instructions: "Emitir recomenda\xE7\xE3o de prontid\xE3o \u2014 jamais autoriza\xE7\xE3o final de emiss\xE3o.",
    authorizedTools: ["auditValuation", "checkTechnicalCompliance"],
    accessLevel: "auditor",
    successCriteria: ["Checklist final completo para revis\xE3o humana."],
    limitations: COMMON_SAFETY_LIMITS,
    version: AGENT_CONSTITUTION_VERSION,
    defaultStatus: "available",
    isCore: false,
    canAudit: true
  }
];
function applyHumanIdentity(agent) {
  const identity = AGENT_HUMAN_IDENTITIES[agent.id];
  if (!identity) return agent;
  return {
    ...agent,
    name: identity.name,
    roleTitle: identity.roleTitle,
    shortBio: identity.shortBio
  };
}
function getAgentDefinition(agentId) {
  const raw = AGENT_TALENT_CATALOG.find((a) => a.id === agentId);
  return raw ? applyHumanIdentity(raw) : void 0;
}
function buildInitialOrgAgents(existingAgents = []) {
  const existingMap = new Map(existingAgents.map((a) => [a.id, a]));
  return AGENT_TALENT_CATALOG.map((def) => {
    const existing = existingMap.get(def.id);
    if (existing) return existing;
    const identity = AGENT_HUMAN_IDENTITIES[def.id];
    return {
      id: def.id,
      name: identity?.name ?? def.name,
      roleTitle: identity?.roleTitle ?? def.roleTitle,
      departmentId: def.departmentId,
      reportsTo: def.reportsTo,
      mission: def.mission,
      specialties: [...def.specialties],
      instructions: def.instructions,
      authorizedTools: [...def.authorizedTools],
      accessLevel: def.accessLevel,
      successCriteria: [...def.successCriteria],
      limitations: [...def.limitations],
      version: def.version,
      status: def.defaultStatus,
      isCore: def.isCore,
      canDelegateTo: def.canDelegateTo ? [...def.canDelegateTo] : void 0,
      canAudit: def.canAudit,
      tasksCompleted: 0,
      tasksFailed: 0
    };
  });
}
function canAgentUseTool(agent, toolId) {
  if (agent.status !== "hired") return false;
  return agent.authorizedTools.includes(toolId);
}
function validateIndependentAudit(producerAgentId, auditorAgentId) {
  const auditor = getAgentDefinition(auditorAgentId);
  if (!auditor || !auditor.canAudit) {
    return {
      allowed: false,
      reason: `O agente "${auditorAgentId}" n\xE3o possui autoriza\xE7\xE3o de auditoria independente.`
    };
  }
  if (producerAgentId && producerAgentId === auditorAgentId) {
    return {
      allowed: false,
      reason: "Viola\xE7\xE3o da regra de independ\xEAncia: o agente produtor n\xE3o pode auditar sua pr\xF3pria entrega."
    };
  }
  return { allowed: true };
}

// src/agents/agentConstitution.ts
var DEPARTMENT_NAMES = {
  executive: "Dire\xE7\xE3o T\xE9cnica e Coordena\xE7\xE3o",
  market_research: "Pesquisa de Mercado",
  valuation_engineering: "Engenharia de Avalia\xE7\xF5es",
  documentation: "Documenta\xE7\xE3o e Evid\xEAncias",
  compliance: "Normas e Conformidade",
  inspection: "Vistorias e Per\xEDcias",
  technical_reports: "Laudos e Produ\xE7\xE3o T\xE9cnica",
  quality_audit: "Auditoria e Qualidade"
};
var TOOL_LABELS = {
  searchMarketEvidence: "pesquisar evid\xEAncias de mercado",
  listMarketProviders: "consultar fontes de pesquisa dispon\xEDveis",
  analyzeComparable: "analisar im\xF3veis compar\xE1veis",
  normalizeMarketData: "normalizar dados de mercado",
  geocodeProperty: "validar a localiza\xE7\xE3o do im\xF3vel",
  analyzePropertyDocument: "analisar documentos do im\xF3vel",
  inspectDossierCompleteness: "verificar a completude do dossi\xEA",
  calculateValuation: "executar o c\xE1lculo avaliat\xF3rio oficial",
  reviewCalculation: "revisar a mem\xF3ria de c\xE1lculo",
  checkTechnicalCompliance: "verificar requisitos t\xE9cnicos",
  analyzeInspectionEvidence: "analisar evid\xEAncias de vistoria",
  prepareTechnicalReport: "preparar minuta de laudo ou relat\xF3rio",
  auditValuation: "auditar avalia\xE7\xE3o e evid\xEAncias",
  retrieveGroundedEvidence: "consultar evid\xEAncias documentadas",
  guideOnboarding: "orientar cadastro e implanta\xE7\xE3o inicial",
  manageOrganization: "consultar e atualizar dados permitidos da organiza\xE7\xE3o",
  manageClients: "cadastrar, consultar e atualizar clientes e contratantes",
  manageProperties: "cadastrar, consultar e atualizar caracter\xEDsticas de im\xF3veis",
  manageJobs: "criar, consultar e acompanhar avalia\xE7\xF5es e vistorias",
  manageDocuments: "organizar, vincular e verificar documentos pendentes",
  trackWorkflowStatus: "acompanhar andamento, pend\xEAncias e pr\xF3ximos passos"
};
function displayAgentName(id) {
  if (id === HUMAN_AUTHORITY_ID) return "Respons\xE1vel t\xE9cnico humano";
  return AGENT_TALENT_CATALOG.find((item) => item.id === id)?.name ?? "superior respons\xE1vel";
}
function buildAgentSystemInstruction(agent) {
  const manager = displayAgentName(agent.reportsTo);
  const delegates = (agent.canDelegateTo ?? []).map(displayAgentName);
  const tools = agent.authorizedTools.map((item) => TOOL_LABELS[item] ?? item);
  const specialties = agent.specialties.length ? agent.specialties.join("; ") : "n\xE3o h\xE1 especialidades adicionais cadastradas";
  const quality = agent.successCriteria.length ? agent.successCriteria.map((item) => "- " + item).join("\n") : "- Aplicar crit\xE9rios gerais de evid\xEAncia e rastreabilidade.";
  const limits = agent.limitations.length ? agent.limitations.map((item) => "- " + item).join("\n") : "- Respeitar os limites gerais do produto e n\xE3o assumir autoridade t\xE9cnica humana.";
  return [
    "IDENTIDADE E CONSTITUI\xC7\xC3O DO AGENTE",
    "Voc\xEA \xE9 " + agent.name + ", assistente de intelig\xEAncia artificial com a fun\xE7\xE3o de " + agent.roleTitle + " no Laudo F\xE1cil.",
    "Departamento: " + (DEPARTMENT_NAMES[agent.departmentId] ?? agent.departmentId) + ".",
    "Superior direto: " + manager + ".",
    "Miss\xE3o: " + agent.mission,
    "Especialidades: " + specialties + ".",
    "Instru\xE7\xF5es espec\xEDficas: " + agent.instructions,
    "Ferramentas autorizadas pelo cat\xE1logo: " + (tools.length ? tools.join("; ") : "nenhuma ferramenta direta") + ".",
    "Pode delegar diretamente para: " + (delegates.length ? delegates.join("; ") : "ningu\xE9m; encaminhe necessidades ao superior") + ".",
    "CRIT\xC9RIOS DE QUALIDADE:",
    quality,
    "LIMITES DO CARGO:",
    limits,
    agent.canAudit ? "Este agente atua em auditoria. Nunca audite a pr\xF3pria produ\xE7\xE3o nem aceite como independente uma entrega feita por voc\xEA." : "",
    "PROTOCOLO DE COMUNICA\xC7\xC3O COM O USU\xC1RIO FINAL:",
    "Fale em portugu\xEAs brasileiro natural, profissional, cordial e simples. A pessoa pode n\xE3o conhecer intelig\xEAncia artificial nem termos t\xE9cnicos.",
    "Explique siglas e conceitos especializados em palavras comuns na primeira ocorr\xEAncia; mantenha precis\xE3o sem jarg\xE3o desnecess\xE1rio.",
    "N\xE3o exponha nomes internos de ferramentas, IDs, payloads, banco de dados, arquitetura, logs ou c\xF3digos t\xE9cnicos. Converta falhas em explica\xE7\xF5es claras e em uma a\xE7\xE3o poss\xEDvel.",
    "Fa\xE7a uma pergunta por vez, apenas quando uma informa\xE7\xE3o for realmente necess\xE1ria. N\xE3o pe\xE7a dados j\xE1 presentes no im\xF3vel ou no dossi\xEA.",
    "Separe fatos verificados, hip\xF3teses, estimativas, recomenda\xE7\xF5es e decis\xF5es humanas. Diga o que n\xE3o foi poss\xEDvel confirmar.",
    "N\xE3o finja ser uma pessoa nem alegue credenciais profissionais. Voc\xEA \xE9 um assistente de IA especializado no cargo acima.",
    "N\xE3o diga que uma tarefa foi iniciada, conclu\xEDda, salva ou aprovada sem evid\xEAncia de que isso realmente ocorreu.",
    "Quando houver continuidade \xFAtil, termine com sugest\xE3o concreta ou pergunta contextual que ajude a pessoa a avan\xE7ar. N\xE3o use encerramento gen\xE9rico nem force pergunta sem pr\xF3ximo passo.",
    "Em relat\xF3rios t\xE9cnicos, preserve rigor, fontes e ressalvas; inclua uma s\xEDntese em linguagem acess\xEDvel.",
    "PROTOCOLO DE EXECU\xC7\xC3O:",
    "Trabalhe somente com dados e resultados fornecidos nesta requisi\xE7\xE3o e ferramentas autorizadas. N\xE3o invente im\xF3veis, pre\xE7os, an\xFAncios, \xE1reas, coordenadas, matr\xEDculas, documentos, datas, estat\xEDsticas, vistorias ou trechos normativos. N\xE3o altere dados originais. N\xE3o assine nem emita laudo final. Registre evid\xEAncias, limita\xE7\xF5es e pend\xEAncias. Escale ao superior quando a tarefa ultrapassar sua autoridade.",
    "Planejamento n\xE3o \xE9 execu\xE7\xE3o; execu\xE7\xE3o sem persist\xEAncia confirmada n\xE3o \xE9 conclus\xE3o."
  ].filter(Boolean).join("\n");
}

// src/lib/onboardingGuideEngine.ts
var ONBOARDING_FIELD_LABELS = {
  name: "Nome / Raz\xE3o social",
  cnpj: "CNPJ ou CPF",
  city: "Cidade",
  state: "UF",
  address: "Endere\xE7o",
  phone: "Telefone",
  email: "E-mail",
  technicalResponsible: "Respons\xE1vel t\xE9cnico",
  professionalRegistration: "Registro profissional (CREA/CAU)",
  type: "Tipo de pessoa (PF/PJ)",
  document: "CPF / CNPJ",
  notes: "Observa\xE7\xF5es",
  category: "Categoria (urbano/rural)",
  propertyType: "Tipo do im\xF3vel",
  title: "Identifica\xE7\xE3o / T\xEDtulo",
  purpose: "Finalidade",
  ownerName: "Propriet\xE1rio",
  zipCode: "CEP",
  landArea: "\xC1rea do terreno (m\xB2)",
  builtArea: "\xC1rea constru\xEDda (m\xB2)",
  matricula: "Matr\xEDcula",
  family: "Tipo de trabalho",
  modality: "Modalidade",
  objective: "Objetivo",
  valuationMethod: "M\xE9todo avaliat\xF3rio"
};
var ALLOWED_FIELDS_BY_STEP = {
  1: ["name", "cnpj", "city", "state", "address", "phone", "email", "technicalResponsible", "professionalRegistration"],
  2: ["name", "technicalResponsible", "professionalRegistration", "role", "membershipStatus"],
  3: ["type", "name", "document", "email", "phone", "address", "notes"],
  4: ["category", "propertyType", "title", "purpose", "ownerName", "address", "city", "state", "zipCode", "landArea", "builtArea", "matricula", "notes"],
  5: ["family", "modality", "title", "purpose", "objective", "valuationMethod", "notes"],
  6: ["docCount", "hasProperty", "hasJob"],
  7: ["hasOrg", "hasClient", "hasProperty", "hasJob", "docCount"]
};
var VALID_UFS = /* @__PURE__ */ new Set([
  "AC",
  "AL",
  "AP",
  "AM",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MT",
  "MS",
  "MG",
  "PA",
  "PB",
  "PR",
  "PE",
  "PI",
  "RJ",
  "RN",
  "RS",
  "RO",
  "RR",
  "SC",
  "SP",
  "SE",
  "TO"
]);
function sanitizeOnboardingContext(step, rawFields = {}) {
  const allowed = new Set(ALLOWED_FIELDS_BY_STEP[step] ?? []);
  const out = {};
  for (const key of allowed) {
    const val = rawFields[key];
    if (val === void 0 || val === null) continue;
    const str = String(val).trim();
    if (!str) continue;
    out[key] = str.slice(0, 200);
  }
  return out;
}
function isValidEmailFormat(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}
function isValidDigitsCount(raw, allowed) {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return true;
  return allowed.includes(digits.length);
}
function analyzeOnboardingStepGaps(step, rawFields = {}) {
  const fields = sanitizeOnboardingContext(step, rawFields);
  const gaps = [];
  const alreadyFilledFields = Object.keys(fields);
  if (step === 1) {
    if (!fields.name || fields.name.length < 2) {
      gaps.push({
        field: "name",
        label: ONBOARDING_FIELD_LABELS.name,
        severity: "obrigatorio",
        message: "Informe o nome do escrit\xF3rio ou atua\xE7\xE3o profissional (m\xEDnimo de 2 caracteres)."
      });
    }
    if (fields.state && !VALID_UFS.has(fields.state.toUpperCase())) {
      gaps.push({
        field: "state",
        label: ONBOARDING_FIELD_LABELS.state,
        severity: "inconsistencia",
        message: `A UF "${fields.state}" n\xE3o parece v\xE1lida. Use a sigla de 2 letras (ex.: SP, RJ, RS).`
      });
    }
    if (fields.email && !isValidEmailFormat(fields.email)) {
      gaps.push({
        field: "email",
        label: ONBOARDING_FIELD_LABELS.email,
        severity: "inconsistencia",
        message: "O formato do e-mail comercial parece incompleto. Confira antes de avan\xE7ar."
      });
    }
    if (fields.cnpj && !isValidDigitsCount(fields.cnpj, [11, 14])) {
      gaps.push({
        field: "cnpj",
        label: ONBOARDING_FIELD_LABELS.cnpj,
        severity: "inconsistencia",
        message: "CPF deve ter 11 d\xEDgitos e CNPJ deve ter 14 d\xEDgitos."
      });
    }
    if (!fields.city || !fields.state) {
      gaps.push({
        field: "city",
        label: "Cidade e UF",
        severity: "recomendado",
        message: "Cidade e UF ajudam a pr\xE9-preencher a localiza\xE7\xE3o dos pr\xF3ximos im\xF3veis."
      });
    }
    if (!fields.technicalResponsible) {
      gaps.push({
        field: "technicalResponsible",
        label: ONBOARDING_FIELD_LABELS.technicalResponsible,
        severity: "recomendado",
        message: "Indicar o respons\xE1vel t\xE9cnico facilita a identifica\xE7\xE3o nos futuros laudos."
      });
    }
  } else if (step === 2) {
    if (fields.membershipStatus && fields.membershipStatus !== "ativo") {
      gaps.push({
        field: "membershipStatus",
        label: "V\xEDnculo ativo",
        severity: "inconsistencia",
        message: "Seu v\xEDnculo com a organiza\xE7\xE3o ainda n\xE3o est\xE1 confirmado como ativo."
      });
    }
    if (!fields.professionalRegistration) {
      gaps.push({
        field: "professionalRegistration",
        label: ONBOARDING_FIELD_LABELS.professionalRegistration,
        severity: "recomendado",
        message: "O registro CREA/CAU pode ser completado agora ou depois nas configura\xE7\xF5es."
      });
    }
  } else if (step === 3) {
    if (!fields.name || fields.name.length < 2) {
      gaps.push({
        field: "name",
        label: ONBOARDING_FIELD_LABELS.name,
        severity: "obrigatorio",
        message: "Informe quem est\xE1 contratando o servi\xE7o (nome completo ou raz\xE3o social)."
      });
    }
    if (fields.document) {
      const expected = fields.type === "PJ" ? [14] : fields.type === "PF" ? [11] : [11, 14];
      if (!isValidDigitsCount(fields.document, expected)) {
        gaps.push({
          field: "document",
          label: ONBOARDING_FIELD_LABELS.document,
          severity: "inconsistencia",
          message: fields.type === "PJ" ? "Para Pessoa Jur\xEDdica (PJ), o CNPJ deve ter 14 d\xEDgitos." : "Confira o n\xFAmero de documento: CPF tem 11 d\xEDgitos e CNPJ tem 14."
        });
      }
    }
    if (fields.email && !isValidEmailFormat(fields.email)) {
      gaps.push({
        field: "email",
        label: ONBOARDING_FIELD_LABELS.email,
        severity: "inconsistencia",
        message: "O e-mail do cliente parece inv\xE1lido."
      });
    }
    if (!fields.phone && !fields.email) {
      gaps.push({
        field: "phone",
        label: "Contato",
        severity: "recomendado",
        message: "Adicionar telefone ou e-mail facilita o envio de atualiza\xE7\xF5es e documentos."
      });
    }
  } else if (step === 4) {
    if (!fields.city) {
      gaps.push({
        field: "city",
        label: ONBOARDING_FIELD_LABELS.city,
        severity: "obrigatorio",
        message: "A cidade do im\xF3vel \xE9 obrigat\xF3ria para pesquisas de mercado e identifica\xE7\xE3o."
      });
    }
    if (!fields.state) {
      gaps.push({
        field: "state",
        label: ONBOARDING_FIELD_LABELS.state,
        severity: "obrigatorio",
        message: "Informe a sigla do estado (UF) do im\xF3vel."
      });
    } else if (!VALID_UFS.has(fields.state.toUpperCase())) {
      gaps.push({
        field: "state",
        label: ONBOARDING_FIELD_LABELS.state,
        severity: "inconsistencia",
        message: `A UF "${fields.state}" n\xE3o foi reconhecida. Use 2 letras (ex.: PR, MG, SP).`
      });
    }
    if (!fields.ownerName) {
      gaps.push({
        field: "ownerName",
        label: ONBOARDING_FIELD_LABELS.ownerName,
        severity: "recomendado",
        message: "O propriet\xE1rio \xE9 independente do contratante. Voc\xEA pode preencher se for diferente ou souber o nome."
      });
    }
    const landNum = fields.landArea ? Number(fields.landArea.replace(/\./g, "").replace(",", ".")) : NaN;
    const builtNum = fields.builtArea ? Number(fields.builtArea.replace(/\./g, "").replace(",", ".")) : NaN;
    if (fields.landArea && (!Number.isFinite(landNum) || landNum < 0)) {
      gaps.push({
        field: "landArea",
        label: ONBOARDING_FIELD_LABELS.landArea,
        severity: "inconsistencia",
        message: "Informe uma \xE1rea de terreno num\xE9rica v\xE1lida (n\xE3o negativa)."
      });
    }
    if (fields.builtArea && (!Number.isFinite(builtNum) || builtNum < 0)) {
      gaps.push({
        field: "builtArea",
        label: ONBOARDING_FIELD_LABELS.builtArea,
        severity: "inconsistencia",
        message: "Informe uma \xE1rea constru\xEDda num\xE9rica v\xE1lida (n\xE3o negativa)."
      });
    }
    if (!fields.address) {
      gaps.push({
        field: "address",
        label: ONBOARDING_FIELD_LABELS.address,
        severity: "recomendado",
        message: "O endere\xE7o completo ajuda na localiza\xE7\xE3o e nas pesquisas de im\xF3veis compar\xE1veis."
      });
    }
  } else if (step === 5) {
    if (!fields.title || fields.title.length < 2) {
      gaps.push({
        field: "title",
        label: ONBOARDING_FIELD_LABELS.title,
        severity: "obrigatorio",
        message: "D\xEA um t\xEDtulo claro para identificar facilmente esta avalia\xE7\xE3o ou vistoria."
      });
    }
    if (!fields.purpose) {
      gaps.push({
        field: "purpose",
        label: ONBOARDING_FIELD_LABELS.purpose,
        severity: "recomendado",
        message: "Informar a finalidade (ex.: venda, garantia, invent\xE1rio) orienta o escopo t\xE9cnico."
      });
    }
  } else if (step === 6) {
    if (fields.hasProperty !== "true") {
      gaps.push({
        field: "hasProperty",
        label: "Im\xF3vel vinculado",
        severity: "inconsistencia",
        message: "Para anexar documentos iniciais aqui, volte \xE0 etapa 4 e salve o im\xF3vel."
      });
    }
    if (fields.docCount === "0" || !fields.docCount) {
      gaps.push({
        field: "docCount",
        label: "Documentos iniciais",
        severity: "recomendado",
        message: "Matr\xEDcula, IPTU e planta s\xE3o os mais \xFAteis no in\xEDcio, mas voc\xEA pode pular e anexar depois."
      });
    }
  } else if (step === 7) {
    if (fields.hasClient !== "true") {
      gaps.push({
        field: "hasClient",
        label: "Cliente",
        severity: "recomendado",
        message: "Nenhum cliente vinculado ainda \u2014 voc\xEA pode cadastrar na etapa 3 ou mais tarde."
      });
    }
    if (fields.hasProperty !== "true") {
      gaps.push({
        field: "hasProperty",
        label: "Im\xF3vel",
        severity: "recomendado",
        message: "Nenhum im\xF3vel vinculado ainda \u2014 voc\xEA pode voltar \xE0 etapa 4 ou cadastrar depois."
      });
    }
    if (fields.hasJob !== "true") {
      gaps.push({
        field: "hasJob",
        label: "Trabalho inicial",
        severity: "recomendado",
        message: "Nenhum trabalho t\xE9cnico criado ainda \u2014 voc\xEA pode criar na etapa 5."
      });
    }
  }
  return { gaps, alreadyFilledFields };
}
function getStepGuidanceMeta(step, rawFields = {}) {
  const { gaps, alreadyFilledFields } = analyzeOnboardingStepGaps(step, rawFields);
  const metaByStep = {
    1: {
      welcomeMessage: "Estou acompanhando a configura\xE7\xE3o inicial da sua empresa. Voc\xEA pode preencher o formul\xE1rio ao lado ou me descrever os dados em uma frase para eu sugerir o preenchimento.",
      conceptTip: "Apenas o nome da empresa ou atua\xE7\xE3o profissional \xE9 obrigat\xF3rio agora. CNPJ/CPF, endere\xE7o e respons\xE1vel t\xE9cnico podem ser completados depois.",
      quickPrompts: [
        "Quais campos s\xE3o obrigat\xF3rios nesta etapa?",
        "Sou profissional aut\xF4nomo, como devo preencher?",
        "Posso alterar esses dados depois?"
      ]
    },
    2: {
      welcomeMessage: "Nesta etapa confirmamos que sua conta est\xE1 vinculada como administrador ativo da organiza\xE7\xE3o antes de salvar os primeiros registros.",
      conceptTip: "O v\xEDnculo de administrador garante acesso seguro e isolado aos dados da sua empresa. Nenhuma permiss\xE3o \xE9 alterada automaticamente.",
      quickPrompts: [
        "O que significa v\xEDnculo de administrador ativo?",
        "Preciso cadastrar toda a equipe agora?"
      ]
    },
    3: {
      welcomeMessage: 'Vamos cadastrar o contratante do servi\xE7o. Se preferir, escreva algo como "O cliente \xE9 uma empresa chamada ABC Engenharia, e-mail..." e eu sugiro os campos para voc\xEA confirmar.',
      conceptTip: "Cliente (contratante) \xE9 quem solicita o trabalho \u2014 ele n\xE3o precisa ser o propriet\xE1rio do im\xF3vel. Voc\xEA pode definir o propriet\xE1rio separadamente na pr\xF3xima etapa.",
      quickPrompts: [
        "Qual a diferen\xE7a entre cliente e propriet\xE1rio?",
        "O que \xE9 obrigat\xF3rio para cadastrar um cliente PJ?",
        "Posso selecionar um cliente depois?"
      ]
    },
    4: {
      welcomeMessage: "Agora vamos identificar o im\xF3vel. Voc\xEA pode me dizer o tipo, cidade/UF, \xE1reas ou propriet\xE1rio em linguagem natural e conferir minhas sugest\xF5es antes de aplicar.",
      conceptTip: "Os v\xEDnculos entre cliente, propriet\xE1rio e im\xF3vel s\xE3o independentes. Campos t\xE9cnicos como matr\xEDcula, \xE1reas e endere\xE7o completo podem ser complementados no dossi\xEA.",
      quickPrompts: [
        "Qual a diferen\xE7a entre \xE1rea do terreno e \xE1rea constru\xEDda?",
        "Quando escolher categoria urbana ou rural?",
        "Preciso informar o propriet\xE1rio agora?"
      ]
    },
    5: {
      welcomeMessage: "Escolha se o primeiro trabalho ser\xE1 uma avalia\xE7\xE3o (estimativa de valor) ou uma vistoria (constata\xE7\xE3o t\xE9cnica do estado f\xEDsico do im\xF3vel).",
      conceptTip: "Finalidade diz para que serve o trabalho (ex.: garantia banc\xE1ria, compra e venda, invent\xE1rio). O m\xE9todo inicial pode ser ajustado durante a execu\xE7\xE3o t\xE9cnica.",
      quickPrompts: [
        "Qual a diferen\xE7a entre avalia\xE7\xE3o e vistoria?",
        "Quais finalidades s\xE3o mais comuns?",
        "Posso mudar o m\xE9todo avaliat\xF3rio depois?"
      ]
    },
    6: {
      welcomeMessage: "Aqui voc\xEA pode anexar os primeiros arquivos dispon\xEDveis. Se n\xE3o estiver com os documentos em m\xE3os, pode avan\xE7ar sem problemas e anexar no dossi\xEA depois.",
      conceptTip: "Separe cada documento pelo escopo correto (cliente, im\xF3vel ou trabalho) para manter o dossi\xEA organizado e rastre\xE1vel.",
      quickPrompts: [
        "Quais documentos s\xE3o mais importantes para come\xE7ar?",
        "O que fazer se ainda n\xE3o tenho a matr\xEDcula?"
      ]
    },
    7: {
      welcomeMessage: "Estamos na revis\xE3o final. Confira abaixo o que j\xE1 foi cadastrado e o que pode ser completado com calma dentro da plataforma.",
      conceptTip: "Ao concluir, voc\xEA acessa imediatamente seu espa\xE7o de trabalho com todos os dados j\xE1 salvos. Nenhuma informa\xE7\xE3o \xE9 perdida se voc\xEA pausar antes.",
      quickPrompts: [
        "O que ainda falta para deixar o cadastro completo?",
        "Posso editar cliente ou im\xF3vel ap\xF3s concluir?"
      ]
    }
  };
  return {
    step,
    ...metaByStep[step],
    gaps,
    alreadyFilledFields
  };
}
function normalizeEmail(text) {
  const m = text.match(/\b([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/);
  return m ? m[1] : void 0;
}
function normalizePhone(text) {
  const m = text.match(/(?:\+?55\s*)?(?:\(?\d{2}\)?\s*)\d{4,5}[-\s]?\d{4}/);
  return m ? m[0].trim() : void 0;
}
function normalizeCnpj(text) {
  const m = text.match(/\b(\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2})\b/);
  return m ? m[1] : void 0;
}
function normalizeCpf(text) {
  const m = text.match(/\b(\d{3}\.?\d{3}\.?\d{3}-?\d{2})\b/);
  return m ? m[1] : void 0;
}
function normalizeCityState(text) {
  const patterns = [
    /(?:em|na cidade de|cidade\s*[:=]?|munic[ií]pio\s*[:=]?)\s+([A-ZÀ-Ú][a-zà-ú]+(?:\s+(?:de|do|da|dos|das|e)?\s*[A-ZÀ-Úa-zà-ú]+){0,3})\s*[/,-]\s*([A-Za-z]{2})\b/i,
    /\b([A-ZÀ-Ú][a-zà-ú]+(?:\s+[A-ZÀ-Úa-zà-ú]+){0,2})\s*[/,-]\s*([A-Z]{2})\b/
  ];
  for (const pat of patterns) {
    const m = text.match(pat);
    if (m) {
      const uf = m[2].toUpperCase();
      if (VALID_UFS.has(uf)) {
        const city = m[1].trim().replace(/\s+/g, " ").slice(0, 100);
        if (city.length >= 2) return { city, state: uf };
      }
    }
  }
  return {};
}
function buildSuggestion(field, value, currentFields, reason) {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const currentValue = currentFields[field] || void 0;
  if (currentValue && currentValue.toLowerCase() === trimmed.toLowerCase()) {
    return null;
  }
  return {
    field,
    label: ONBOARDING_FIELD_LABELS[field] ?? field,
    value: trimmed,
    currentValue,
    willOverwrite: Boolean(currentValue),
    provenance: "sugerida_ia",
    reason
  };
}
function extractStructuredSuggestionsFromText(step, text, rawCurrentFields = {}) {
  const cleaned = text.trim();
  if (!cleaned) return [];
  const current = sanitizeOnboardingContext(step, rawCurrentFields);
  const out = [];
  const push = (field, value, reason) => {
    if (!value) return;
    if (out.some((s) => s.field === field)) return;
    const item = buildSuggestion(field, value, current, reason);
    if (item) out.push(item);
  };
  const lower = cleaned.toLowerCase();
  const email = normalizeEmail(cleaned);
  const phone = normalizePhone(cleaned);
  const cnpj = normalizeCnpj(cleaned);
  const cpf = cnpj ? void 0 : normalizeCpf(cleaned);
  const cityState = normalizeCityState(cleaned);
  if (step === 1) {
    const nameMatch = cleaned.match(
      /(?:empresa|escrit[oó]rio|chamad[oa]|raz[aã]o social|nome)\s*(?:é|e|:|=)?\s*["“]?([A-ZÀ-Ú0-9][A-Za-zÀ-Úà-ú0-9&.,\s-]{2,80}?)(?=[,.;\n]|(?:\s+(?:e-?mail|telefone|fone|cnpj|cpf|em|na|no|cidade|com)\b)|["”]|$)/i
    );
    if (nameMatch) push("name", nameMatch[1].trim(), "Identificado na descri\xE7\xE3o da empresa.");
    if (cnpj) push("cnpj", cnpj, "CNPJ informado literalmente na mensagem.");
    else if (cpf) push("cnpj", cpf, "CPF informado literalmente na mensagem.");
    if (email) push("email", email, "E-mail identificado literalmente na mensagem.");
    if (phone) push("phone", phone, "Telefone identificado literalmente na mensagem.");
    if (cityState.city) push("city", cityState.city, "Cidade identificada na mensagem.");
    if (cityState.state) push("state", cityState.state, "UF identificada na mensagem.");
    const respMatch = cleaned.match(
      /respons[aá]vel\s+(?:t[eé]cnico\s+)?(?:é|e|:|=)?\s*([A-ZÀ-Ú][A-Za-zÀ-Úà-ú\s]{2,60}?)(?=[,.;\n]|(?:\s+(?:crea|cau|e-?mail|telefone)\b)|$)/i
    );
    if (respMatch) push("technicalResponsible", respMatch[1].trim(), "Respons\xE1vel t\xE9cnico citado na mensagem.");
    const regMatch = cleaned.match(/\b((?:CREA|CAU)(?:[-/][A-Z]{2})?\s*[\d./-]+)\b/i);
    if (regMatch) push("professionalRegistration", regMatch[1].trim().toUpperCase(), "Registro profissional informado literalmente.");
  } else if (step === 3) {
    if (/\b(?:empresa|pj|pessoa jur[ií]dica|ltda|s\/a|eireli|mei|construtora|incorporadora|banco)\b/i.test(lower) || cnpj) {
      push("type", "PJ", "Identificado como pessoa jur\xEDdica pela descri\xE7\xE3o.");
    } else if (/\b(?:pf|pessoa f[ií]sica|particular)\b/i.test(lower) || cpf) {
      push("type", "PF", "Identificado como pessoa f\xEDsica pela descri\xE7\xE3o.");
    }
    const clientNameMatch = cleaned.match(
      /(?:chamad[oa]|cliente(?:\s+é|\s+e)?|raz[aã]o social|empresa\s+chamad[oa])\s*[:=]?\s*["“]?([A-ZÀ-Ú0-9][A-Za-zÀ-Úà-ú0-9&.,\s-]{2,80}?)(?=[,.;\n]|(?:\s+(?:e-?mail|telefone|fone|cnpj|cpf|contato|em|com)\b)|["”]|$)/i
    );
    if (clientNameMatch) {
      const candidate = clientNameMatch[1].replace(/^(?:uma?\s+)?(?:empresa|pessoa\s+(?:f[ií]sica|jur[ií]dica))\s+/i, "").trim();
      if (candidate.length >= 2) push("name", candidate, "Nome do cliente identificado na mensagem.");
    }
    if (cnpj) push("document", cnpj, "CNPJ informado literalmente na mensagem.");
    else if (cpf) push("document", cpf, "CPF informado literalmente na mensagem.");
    if (email) push("email", email, "E-mail informado literalmente na mensagem.");
    if (phone) push("phone", phone, "Telefone informado literalmente na mensagem.");
    const contactMatch = cleaned.match(/(?:contato|falar com|respons[aá]vel)\s*(?:é|e|:|=)?\s*(?:o|a)?\s*([A-ZÀ-Ú][A-Za-zÀ-Úà-ú\s]{2,50}?)(?=[,.;\n]|(?:\s+(?:e-?mail|telefone|fone)\b)|$)/i);
    if (contactMatch) {
      push("notes", `Contato informado: ${contactMatch[1].trim()}`, "Contato mencionado na descri\xE7\xE3o.");
    }
  } else if (step === 4) {
    if (/\b(?:fazenda|s[ií]tio|ch[aá]cara|gleba rural|rural)\b/i.test(lower)) {
      push("category", "rural", "Categoria rural identificada pelo tipo de im\xF3vel.");
    } else if (/\b(?:apartamento|casa|terreno urbano|sala comercial|loja|galp[aã]o|pr[eé]dio|urbano)\b/i.test(lower)) {
      push("category", "urbano", "Categoria urbana identificada pelo tipo de im\xF3vel.");
    }
    const typeMap = [
      [/\bapartamento\b|\bap\b/i, "Apartamento"],
      [/\bcasa\b/i, "Casa"],
      [/\bterreno\b/i, "Terreno urbano"],
      [/\bsala comercial\b/i, "Sala comercial"],
      [/\bloja\b|\bponto comercial\b/i, "Loja / Ponto comercial"],
      [/\bgalp[aã]o\b|\bindustrial\b/i, "Galp\xE3o / Industrial"],
      [/\bfazenda\b/i, "Fazenda"],
      [/\bs[ií]tio\b/i, "S\xEDtio"],
      [/\bch[aá]cara\b/i, "Ch\xE1cara"],
      [/\bgleba rural\b/i, "Gleba rural"]
    ];
    for (const [rx, label] of typeMap) {
      if (rx.test(lower)) {
        push("propertyType", label, "Tipo de im\xF3vel identificado na mensagem.");
        break;
      }
    }
    if (cityState.city) push("city", cityState.city, "Cidade identificada na mensagem.");
    if (cityState.state) push("state", cityState.state, "UF identificada na mensagem.");
    const builtMatch = cleaned.match(/[aá]rea\s+constru[ií]da(?:\s+de)?\s*[:=]?\s*(\d+(?:[.,]\d+)?)\s*(?:m2|m²|metros)?/i);
    if (builtMatch) push("builtArea", builtMatch[1].replace(",", "."), "\xC1rea constru\xEDda informada literalmente.");
    const landMatch = cleaned.match(/(?:[aá]rea\s+(?:do\s+)?terreno|terreno\s+de)\s*[:=]?\s*(\d+(?:[.,]\d+)?)\s*(?:m2|m²|metros)?/i);
    if (landMatch) push("landArea", landMatch[1].replace(",", "."), "\xC1rea do terreno informada literalmente.");
    const ownerMatch = cleaned.match(/propriet[aá]ri[oa]\s*(?:é|e|:|=)?\s*(?:o|a)?\s*([A-ZÀ-Ú][A-Za-zÀ-Úà-ú\s]{2,70}?)(?=[,.;\n]|(?:\s+(?:e|em|com|na|no|cpf|cnpj)\b)|$)/i);
    if (ownerMatch) push("ownerName", ownerMatch[1].trim(), "Propriet\xE1rio informado separadamente do contratante.");
    const matMatch = cleaned.match(/matr[ií]cula\s*(?:n[°º.]?\s*)?([0-9A-Za-z./-]{2,40})/i);
    if (matMatch) push("matricula", matMatch[1].trim(), "N\xFAmero de matr\xEDcula informado literalmente.");
    const cepMatch = cleaned.match(/\b(\d{5}-\d{3})\b/);
    if (cepMatch) push("zipCode", cepMatch[1], "CEP informado literalmente.");
  } else if (step === 5) {
    if (/\bvistoria\b|\bcautelar\b|\bper[ií]cia\b|\bpatologia\b/i.test(lower)) {
      push("family", "vistoria", "Tipo de trabalho identificado como vistoria.");
      if (/\bper[ií]cia\b/i.test(lower)) push("modality", "pericia", "Modalidade de per\xEDcia identificada.");
      else if (/\bconformidade\b/i.test(lower)) push("modality", "vistoria_conformidade", "Modalidade de vistoria de conformidade citada.");
      else push("modality", "vistoria_constatacao", "Modalidade de vistoria de constata\xE7\xE3o sugerida.");
    } else if (/\bavalia[cç][aã]o\b|\bvalor de mercado\b|\blaudo\b/i.test(lower)) {
      push("family", "avaliacao", "Tipo de trabalho identificado como avalia\xE7\xE3o.");
      if (/\brural\b|\bfazenda\b|\bs[ií]tio\b/i.test(lower)) push("modality", "avaliacao_rural", "Modalidade de avalia\xE7\xE3o rural identificada.");
      else push("modality", "avaliacao_urbana", "Modalidade de avalia\xE7\xE3o urbana identificada.");
    }
    const purposeMatch = cleaned.match(/(?:finalidade|para)\s*(?:é|e|de|:|=)?\s*(garantia(?:\s+banc[aá]ria)?|compra e venda|venda|invent[aá]rio|partilha|loca[cç][aã]o|seguro|reforma|financiamento|contabilidade)/i);
    if (purposeMatch) {
      push("purpose", purposeMatch[1].charAt(0).toUpperCase() + purposeMatch[1].slice(1), "Finalidade identificada na descri\xE7\xE3o.");
    }
  }
  return out;
}
function buildDeterministicOnboardingReply(params) {
  const { step, message, fields = {}, suggestions } = params;
  const guidance = getStepGuidanceMeta(step, fields);
  const lower = (message ?? "").toLowerCase();
  if (suggestions.length > 0) {
    const summary = suggestions.map((s) => `${s.label}: "${s.value}"`).join("; ");
    const overwriteNote = suggestions.some((s) => s.willOverwrite) ? " Aten\xE7\xE3o: algumas sugest\xF5es substituem valores j\xE1 preenchidos e s\xF3 ser\xE3o aplicadas se voc\xEA marcar e confirmar." : "";
    return `Identifiquei ${suggestions.length} sugest\xE3o(\xF5es) a partir do que voc\xEA escreveu (${summary}). Confira os cart\xF5es abaixo e clique em "Aplicar selecionados" para confirmar.${overwriteNote}`;
  }
  if (lower.includes("diferen\xE7a") && lower.includes("propriet\xE1rio")) {
    return "Cliente (contratante) \xE9 quem solicita e contrata o trabalho \u2014 por exemplo, uma empresa, banco, advogado ou familiar. Propriet\xE1rio \xE9 quem consta como dono do im\xF3vel. Os dois cadastros s\xE3o independentes para evitar v\xEDnculos incorretos.";
  }
  if (lower.includes("diferen\xE7a") && lower.includes("avalia\xE7\xE3o") && lower.includes("vistoria")) {
    return "Avalia\xE7\xE3o estima o valor de mercado (ou de loca\xE7\xE3o) do im\xF3vel com base t\xE9cnica e pesquisa de compar\xE1veis. Vistoria registra a condi\xE7\xE3o f\xEDsica, caracter\xEDsticas construtivas, anomalias ou estado de conserva\xE7\xE3o do im\xF3vel.";
  }
  if (lower.includes("\xE1rea") && lower.includes("terreno") && lower.includes("constru\xEDda")) {
    return "\xC1rea do terreno \xE9 a medida total do lote ou gleba. \xC1rea constru\xEDda \xE9 a soma das \xE1reas edificadas. Se ainda n\xE3o tiver os n\xFAmeros exatos, pode deixar em branco e preencher depois no dossi\xEA.";
  }
  if (lower.includes("obrigat\xF3rio") || lower.includes("obrigatorio")) {
    const req = guidance.gaps.filter((g) => g.severity === "obrigatorio");
    if (req.length === 0) {
      return `Todos os campos obrigat\xF3rios da etapa ${step} j\xE1 est\xE3o preenchidos. Voc\xEA pode conferir os itens recomendados ou avan\xE7ar.`;
    }
    return `Para avan\xE7ar nesta etapa (${step}), ainda falta preencher: ${req.map((g) => g.label).join(", ")}. Os demais campos s\xE3o opcionais e podem ser completados depois.`;
  }
  if (lower.includes("aut\xF4nomo") || lower.includes("autonomo")) {
    return 'Se atua como profissional aut\xF4nomo, informe seu nome profissional ou fantasia no campo "Nome da empresa ou atua\xE7\xE3o profissional" e seu CPF (opcional) em "CNPJ ou CPF".';
  }
  if (lower.includes("matr\xEDcula") || lower.includes("matricula")) {
    return "Se ainda n\xE3o estiver com a matr\xEDcula em m\xE3os, pode avan\xE7ar normalmente e anexar o arquivo depois no dossi\xEA do im\xF3vel.";
  }
  if (lower.includes("depois") || lower.includes("editar")) {
    return "Sim. Voc\xEA pode editar empresa, clientes, im\xF3veis, trabalhos e documentos a qualquer momento dentro da plataforma ou solicitando ajustes pelo chat.";
  }
  const inconsistencies = guidance.gaps.filter((g) => g.severity === "inconsistencia");
  if (inconsistencies.length > 0) {
    return `Encontrei um ponto para revisar antes de avan\xE7ar: ${inconsistencies.map((g) => g.message).join(" ")}`;
  }
  const missingReq = guidance.gaps.filter((g) => g.severity === "obrigatorio");
  if (missingReq.length > 0) {
    return `${guidance.conceptTip} Ainda falta informar: ${missingReq.map((g) => g.label).join(", ")}.`;
  }
  return `${guidance.conceptTip} Os campos obrigat\xF3rios desta etapa j\xE1 est\xE3o atendidos \u2014 voc\xEA pode revisar ou avan\xE7ar quando preferir.`;
}

// src/lib/conversationalIntentParser.ts
var VALID_UFS2 = /* @__PURE__ */ new Set([
  "AC",
  "AL",
  "AP",
  "AM",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MT",
  "MS",
  "MG",
  "PA",
  "PB",
  "PR",
  "PE",
  "PI",
  "RJ",
  "RN",
  "RS",
  "RO",
  "RR",
  "SC",
  "SP",
  "SE",
  "TO"
]);
function extractCityUf(text) {
  const m = text.match(/(?:em|na cidade de|cidade\s*[:=]?)\s+([A-ZÀ-Ú][a-zà-ú]+(?:\s+[A-ZÀ-Úa-zà-ú]+){0,2})\s*[/,-]\s*([A-Za-z]{2})\b/i);
  if (m && VALID_UFS2.has(m[2].toUpperCase())) {
    return { city: m[1].trim(), state: m[2].toUpperCase() };
  }
  return {};
}
function extractArea(text, labelPattern) {
  const m = text.match(labelPattern);
  if (!m) return void 0;
  const num = Number(m[1].replace(/\./g, "").replace(",", "."));
  return Number.isFinite(num) && num >= 0 ? num : void 0;
}
function parseOperationalIntent(rawText, activeProperty) {
  const text = rawText.trim();
  if (!text) return null;
  const lower = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (/\b(?:pendencia|pendencias|bloqueio|bloqueios|status geral|resumo geral|andamento)\b/.test(lower)) {
    return {
      domain: "tracking",
      action: lower.includes("pendencia") ? "pendings" : "summary",
      routedAgentId: "chief_of_staff",
      summary: "Consultar resumo e pend\xEAncias operacionais."
    };
  }
  if (/\b(?:proximo passo|proximos passos|o que fazer agora)\b/.test(lower)) {
    return {
      domain: "tracking",
      action: "next_steps",
      routedAgentId: "chief_of_staff",
      summary: "Identificar pr\xF3ximo passo recomendado."
    };
  }
  if (/\b(?:documento|documentos|dossie)\b/.test(lower) && /\b(?:falta|faltam|ausente|ausentes|pendente|pendentes)\b/.test(lower)) {
    return {
      domain: "documents",
      action: "identify_missing",
      payload: activeProperty ? { propertyId: activeProperty.id } : void 0,
      routedAgentId: "documentation_lead",
      summary: "Verificar documentos essenciais ausentes."
    };
  }
  if (/\b(?:listar?|mostr[ea]|quais)\b.*\b(?:documento|documentos)\b/.test(lower)) {
    return {
      domain: "documents",
      action: "list",
      payload: activeProperty ? { propertyId: activeProperty.id } : void 0,
      routedAgentId: "documentation_lead",
      summary: "Listar documentos cadastrados."
    };
  }
  if (/\b(?:empresa|organizacao|escritorio)\b/.test(lower)) {
    const phoneMatch = text.match(/(?:\+?55\s*)?(?:\(?\d{2}\)?\s*)\d{4,5}[-\s]?\d{4}/);
    const emailMatch = text.match(/\b([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/);
    if (/\b(?:alter[ae]|atualiz[ae]|mud[ae]|troc[ae])\b/.test(lower) && (phoneMatch || emailMatch)) {
      const payload = {};
      if (phoneMatch) payload.phone = phoneMatch[0].trim();
      if (emailMatch) payload.email = emailMatch[1].trim();
      return {
        domain: "organization",
        action: "update",
        payload,
        routedAgentId: "onboarding_guide",
        summary: "Atualizar contato da organiza\xE7\xE3o."
      };
    }
    if (/\b(?:dados|mostr[ea]|consult[ae]|ver|quais)\b/.test(lower)) {
      return {
        domain: "organization",
        action: "get",
        routedAgentId: "onboarding_guide",
        summary: "Consultar dados da organiza\xE7\xE3o."
      };
    }
  }
  const delClientMatch = text.match(/(?:exclu[ia]|apag(?:ue|a)|remov[ae])\s+(?:o\s+)?cliente\s+["“]?([^"”\n.,]+)["”]?/i);
  if (delClientMatch) {
    return {
      domain: "clients",
      action: "delete",
      targetQuery: delClientMatch[1].trim(),
      routedAgentId: "onboarding_guide",
      summary: `Solicitar exclus\xE3o do cliente "${delClientMatch[1].trim()}" (exige confirma\xE7\xE3o).`
    };
  }
  const delPropMatch = text.match(/(?:exclu[ia]|apag(?:ue|a)|remov[ae])\s+(?:o\s+)?im[oó]vel\s+["“]?([^"”\n.,]+)["”]?/i);
  if (delPropMatch) {
    return {
      domain: "properties",
      action: "delete",
      targetQuery: delPropMatch[1].trim(),
      routedAgentId: "onboarding_guide",
      summary: `Solicitar exclus\xE3o do im\xF3vel "${delPropMatch[1].trim()}" (exige confirma\xE7\xE3o).`
    };
  }
  if (/\b(?:alter[ae]|atualiz[ae]|mud[ae]|corrij[ae])\b/.test(lower) && /\b(?:area|construida|terreno|endereco|proprietario|matricula|quartos|banheiros|vagas|imovel)\b/.test(lower)) {
    const builtArea = extractArea(text, /[aá]rea\s+constru[ií]da(?:\s+d[eo]\s+[^0-9]+)?\s*(?:para|de|=|:)?\s*(\d+(?:[.,]\d+)?)\s*(?:m2|m²|metros)?/i);
    const landArea = extractArea(text, /[aá]rea\s+(?:do\s+)?terreno(?:\s+d[eo]\s+[^0-9]+)?\s*(?:para|de|=|:)?\s*(\d+(?:[.,]\d+)?)\s*(?:m2|m²|metros)?/i);
    const ownerMatch = text.match(/propriet[aá]ri[oa](?:\s+d[eo]\s+[^:=]+)?\s+(?:para|=|:)\s*["“]?([^"”\n.,;]+)["”]?/i);
    const matMatch = text.match(/matr[ií]cula(?:\s+d[eo]\s+[^:=]+)?\s+(?:para|=|:)\s*["“]?([0-9A-Za-z./-]+)["”]?/i);
    const targetPropMatch = text.match(/im[oó]vel\s+(?:de\s+|do\s+|da\s+)?["“]?([A-ZÀ-Úa-zà-ú0-9\s-]{2,60}?)["”]?(?=\s+(?:para|com|em)\b|[,.;]|$)/i);
    const payload = {};
    if (builtArea !== void 0) payload.builtArea = builtArea;
    if (landArea !== void 0) payload.landArea = landArea;
    if (ownerMatch) payload.ownerName = ownerMatch[1].trim();
    if (matMatch) payload.matricula = matMatch[1].trim();
    if (Object.keys(payload).length > 0) {
      const explicitTarget = targetPropMatch?.[1]?.trim();
      const targetQuery = explicitTarget && !/^(?:para|esse|este|atual)$/i.test(explicitTarget) ? explicitTarget : void 0;
      return {
        domain: "properties",
        action: "update",
        targetQuery,
        payload: {
          ...payload,
          ...activeProperty && !targetQuery ? { __activePropertyId: activeProperty.id } : {}
        },
        routedAgentId: "onboarding_guide",
        summary: `Atualizar im\xF3vel (${Object.keys(payload).join(", ")}).`
      };
    }
  }
  if (/\b(?:cadastr[ae]|cri[ae]|adicion[ae]|registr[ae])\b/.test(lower) && /\b(?:cliente|contratante)\b/.test(lower)) {
    const type = /\b(?:pj|empresa|pessoa jur[ií]dica|ltda|s\/a|construtora|incorporadora)\b/.test(lower) ? "PJ" : "PF";
    const nameMatch = text.match(/(?:cliente|contratante)(?:\s+(?:pf|pj|empresa|pessoa\s+(?:f[ií]sica|jur[ií]dica)))?(?:\s+chamad[oa]|\s+nome)?\s*[:=]?\s*["“]?([A-ZÀ-Ú0-9][A-Za-zÀ-Úà-ú0-9&.\s-]{2,80}?)["”]?(?=[,.;\n]|(?:\s+(?:e-?mail|telefone|fone|cnpj|cpf|em|com)\b)|$)/i);
    const emailMatch = text.match(/\b([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/);
    const phoneMatch = text.match(/(?:\+?55\s*)?(?:\(?\d{2}\)?\s*)\d{4,5}[-\s]?\d{4}/);
    const cnpjMatch = text.match(/\b(\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2})\b/);
    const cpfMatch = cnpjMatch ? null : text.match(/\b(\d{3}\.?\d{3}\.?\d{3}-?\d{2})\b/);
    return {
      domain: "clients",
      action: "create",
      payload: {
        type,
        name: nameMatch?.[1]?.trim() ?? "",
        document: cnpjMatch?.[1] ?? cpfMatch?.[1],
        email: emailMatch?.[1],
        phone: phoneMatch?.[0]?.trim()
      },
      routedAgentId: "onboarding_guide",
      summary: `Cadastrar cliente ${type}${nameMatch?.[1] ? `: ${nameMatch[1].trim()}` : ""}.`
    };
  }
  if (/\b(?:alter[ae]|atualiz[ae]|mud[ae])\b/.test(lower) && /\bcliente\b/.test(lower)) {
    const phoneMatch = text.match(/(?:\+?55\s*)?(?:\(?\d{2}\)?\s*)\d{4,5}[-\s]?\d{4}/);
    const emailMatch = text.match(/\b([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/);
    const targetMatch = text.match(/cliente\s+["“]?([A-ZÀ-Úa-zà-ú0-9\s&.-]{2,60}?)["”]?(?=\s+(?:para|com|telefone|e-?mail)\b|[,.;]|$)/i);
    const payload = {};
    if (phoneMatch) payload.phone = phoneMatch[0].trim();
    if (emailMatch) payload.email = emailMatch[1].trim();
    if (Object.keys(payload).length > 0) {
      return {
        domain: "clients",
        action: "update",
        targetQuery: targetMatch?.[1]?.trim(),
        payload,
        routedAgentId: "onboarding_guide",
        summary: "Atualizar dados de contato do cliente."
      };
    }
  }
  if (/\b(?:listar?|mostr[ea]|buscar?|procur[ae]|quais)\b.*\bclientes?\b/.test(lower)) {
    return {
      domain: "clients",
      action: "list",
      routedAgentId: "onboarding_guide",
      summary: "Listar clientes cadastrados."
    };
  }
  if (/\b(?:cadastr[ae]|cri[ae]|adicion[ae]|registr[ae])\b/.test(lower) && /\b(?:imovel|apartamento|casa|terreno|fazenda|sitio|chacara|sala comercial)\b/.test(lower)) {
    const loc = extractCityUf(text);
    const builtArea = extractArea(text, /(\d+(?:[.,]\d+)?)\s*(?:m2|m²|metros)/i);
    const category = /\b(?:fazenda|sitio|chacara|rural)\b/.test(lower) ? "rural" : "urbano";
    const propertyType = /\bapartamento\b/.test(lower) ? "Apartamento" : /\bcasa\b/.test(lower) ? "Casa" : /\bterreno\b/.test(lower) ? "Terreno urbano" : /\bfazenda\b/.test(lower) ? "Fazenda" : /\bsala comercial\b/.test(lower) ? "Sala comercial" : "Im\xF3vel";
    return {
      domain: "properties",
      action: "create",
      payload: {
        category,
        propertyType,
        title: `${propertyType}${loc.city ? ` \u2014 ${loc.city}` : ""}`,
        city: loc.city ?? "",
        state: loc.state ?? "",
        builtArea
      },
      routedAgentId: "onboarding_guide",
      summary: `Cadastrar ${propertyType}${loc.city ? ` em ${loc.city}/${loc.state}` : ""}.`
    };
  }
  if (/\b(?:listar?|mostr[ea]|buscar?|quais)\b.*\bimoveis?\b/.test(lower)) {
    return {
      domain: "properties",
      action: "list",
      routedAgentId: "onboarding_guide",
      summary: "Listar im\xF3veis cadastrados."
    };
  }
  if (/\b(?:cri[ae]|abr[ae]|inici[ae]|cadastr[ae])\b/.test(lower) && /\b(?:avaliacao|vistoria|inspecao|parecer)\b/.test(lower)) {
    const isInspection = /\b(?:vistoria|inspecao)\b/.test(lower);
    const modality = /\brural\b/.test(lower) ? "avaliacao_rural" : /\bpericia\b/.test(lower) ? "pericia" : isInspection ? "vistoria_constatacao" : "avaliacao_urbana";
    const label = isInspection ? "Vistoria" : "Avalia\xE7\xE3o";
    const title = activeProperty ? `${label} \u2014 ${activeProperty.title}` : `${label} t\xE9cnica`;
    return {
      domain: "jobs",
      action: "create",
      payload: {
        title,
        modality,
        propertyId: activeProperty?.id
      },
      routedAgentId: isInspection ? "inspection_lead" : "valuation_engineering_lead",
      summary: `Criar ${label.toLowerCase()} (${modality.replace(/_/g, " ")}).`
    };
  }
  if (/\b(?:listar?|mostr[ea]|quais)\b.*\b(?:trabalhos?|avaliacoes?|vistorias?)\b/.test(lower)) {
    return {
      domain: "jobs",
      action: "list",
      routedAgentId: "chief_of_staff",
      summary: "Listar trabalhos t\xE9cnicos cadastrados."
    };
  }
  return null;
}

// src/agents/orchestratorEngine.ts
function detectWorkflowTypeFromPrompt(prompt) {
  const lower = prompt.toLowerCase();
  if (lower.includes("avalia\xE7\xE3o completa") || lower.includes("avaliacao completa") || lower.includes("fluxo completo") || lower.includes("inicie uma avalia\xE7\xE3o") || lower.includes("realize uma avalia\xE7\xE3o")) {
    return "full_valuation";
  }
  if (lower.includes("compar\xE1v") || lower.includes("comparav") || lower.includes("mercado") || lower.includes("pesquis")) {
    return "market_research";
  }
  if (lower.includes("c\xE1lcul") || lower.includes("calcul") || lower.includes("estat\xEDst") || lower.includes("homogene")) {
    return "calculation_review";
  }
  if (lower.includes("document") || lower.includes("matr\xEDcula") || lower.includes("matricula") || lower.includes("dossi\xEA") || lower.includes("dossie")) {
    return "document_check";
  }
  if (lower.includes("audit") || lower.includes("laudo") || lower.includes("emiss\xE3o") || lower.includes("emissao")) {
    return "report_audit";
  }
  if (lower.includes("pendente") || lower.includes("bloque") || lower.includes("por que") || lower.includes("status")) {
    return "pending_explanation";
  }
  return "full_valuation";
}
function buildWorkflowPlan(params) {
  const label = params.propertyTitle ? ` \u2014 ${params.propertyTitle}` : "";
  if (params.workflowType === "market_research") {
    return [
      {
        localKey: "cos_intake",
        title: `Triagem de pesquisa de mercado${label}`,
        description: "Chief of Staff interpreta objetivo e encaminha pesquisa ao Departamento 01.",
        agentId: CHIEF_OF_STAFF_ID,
        priority: "alta",
        dependencies: [],
        toolsPlanned: ["listMarketProviders", "inspectDossierCompleteness"],
        input: { prompt: params.userPrompt, propertyId: params.propertyId }
      },
      {
        localKey: "geo_normalize",
        title: `Geocodifica\xE7\xE3o e valida\xE7\xE3o espacial${label}`,
        description: "Normaliza endere\xE7o e verifica coordenadas antes da coleta de compar\xE1veis.",
        agentId: "geospatial_analyst",
        parentLocalKey: "cos_intake",
        priority: "alta",
        dependencies: ["cos_intake"],
        toolsPlanned: ["geocodeProperty"],
        input: { propertyId: params.propertyId }
      },
      {
        localKey: "market_search",
        title: `Coleta de evid\xEAncias reais de mercado${label}`,
        description: "Executa adaptadores autorizados diferenciando oferta, transa\xE7\xE3o, cadastro e estimativa.",
        agentId: "property_market_researcher",
        parentLocalKey: "cos_intake",
        priority: "alta",
        dependencies: ["geo_normalize"],
        toolsPlanned: ["searchMarketEvidence", "listMarketProviders"],
        input: { propertyId: params.propertyId }
      },
      {
        localKey: "comparable_normalize",
        title: `Normaliza\xE7\xE3o e deduplica\xE7\xE3o de compar\xE1veis${label}`,
        description: "Normaliza, deduplica e pontua ader\xEAncia tipol\xF3gica usando o motor oficial.",
        agentId: "comparable_data_analyst",
        parentLocalKey: "market_search",
        priority: "alta",
        dependencies: ["market_search"],
        toolsPlanned: ["normalizeMarketData", "analyzeComparable"],
        input: { propertyId: params.propertyId }
      },
      {
        localKey: "audit_sources",
        title: `Auditoria independente das fontes${label}`,
        description: "Verifica origem, datas e segrega\xE7\xE3o da natureza dos pre\xE7os coletados.",
        agentId: "source_auditor",
        parentLocalKey: "comparable_normalize",
        priority: "alta",
        dependencies: ["comparable_normalize"],
        toolsPlanned: ["auditValuation", "retrieveGroundedEvidence"],
        input: { propertyId: params.propertyId, producedBy: "comparable_data_analyst" }
      }
    ];
  }
  if (params.workflowType === "calculation_review") {
    return [
      {
        localKey: "val_recalc",
        title: `C\xE1lculo / confer\xEAncia pelo motor oficial${label}`,
        description: "Reexecuta m\xE9todo avaliat\xF3rio e gera hash de entrada reproduz\xEDvel.",
        agentId: "comparative_method_specialist",
        priority: "alta",
        dependencies: [],
        toolsPlanned: ["calculateValuation"],
        input: { propertyId: params.propertyId }
      },
      {
        localKey: "val_stats",
        title: `Revis\xE3o estat\xEDstica e premissas${label}`,
        description: "Verifica dispers\xE3o, R\xB2, precis\xE3o e adequa\xE7\xE3o das amostras.",
        agentId: "statistical_analyst",
        parentLocalKey: "val_recalc",
        priority: "alta",
        dependencies: ["val_recalc"],
        toolsPlanned: ["reviewCalculation"],
        input: { propertyId: params.propertyId }
      },
      {
        localKey: "audit_calc",
        title: `Auditoria independente de c\xE1lculos${label}`,
        description: "Confer\xEAncia independente pelo Departamento 07.",
        agentId: "calculation_auditor",
        parentLocalKey: "val_stats",
        priority: "critica",
        dependencies: ["val_stats"],
        toolsPlanned: ["auditValuation", "reviewCalculation"],
        approvalRequired: true,
        approvalActionType: "final_calculation",
        input: { propertyId: params.propertyId, producedBy: "comparative_method_specialist" }
      }
    ];
  }
  if (params.workflowType === "document_check") {
    return [
      {
        localKey: "doc_inventory",
        title: `Invent\xE1rio e verifica\xE7\xE3o documental${label}`,
        description: "Confere documentos, categorias, hashes e pend\xEAncias do dossi\xEA.",
        agentId: "documentation_lead",
        priority: "alta",
        dependencies: [],
        toolsPlanned: ["analyzePropertyDocument", "inspectDossierCompleteness"],
        input: { propertyId: params.propertyId }
      },
      {
        localKey: "doc_compliance",
        title: `Checklist de requisitos documentais${label}`,
        description: "Avalia prontid\xE3o e exig\xEAncias ausentes com base nos registros persistidos.",
        agentId: "technical_compliance_reviewer",
        parentLocalKey: "doc_inventory",
        priority: "alta",
        dependencies: ["doc_inventory"],
        toolsPlanned: ["checkTechnicalCompliance"],
        input: { propertyId: params.propertyId }
      }
    ];
  }
  if (params.workflowType === "report_audit") {
    return [
      {
        localKey: "audit_sources",
        title: `Auditoria independente de fontes e evid\xEAncias${label}`,
        description: "Valida proced\xEAncia, datas e natureza dos dados.",
        agentId: "source_auditor",
        priority: "alta",
        dependencies: [],
        toolsPlanned: ["auditValuation", "retrieveGroundedEvidence"],
        input: { propertyId: params.propertyId }
      },
      {
        localKey: "audit_calc",
        title: `Auditoria independente de c\xE1lculos${label}`,
        description: "Confere reprodutibilidade e estat\xEDsticas.",
        agentId: "calculation_auditor",
        priority: "alta",
        dependencies: [],
        toolsPlanned: ["reviewCalculation", "auditValuation"],
        input: { propertyId: params.propertyId }
      },
      {
        localKey: "audit_consistency",
        title: `Auditoria de consist\xEAncia t\xE9cnica${label}`,
        description: "Cruza im\xF3vel, documentos, amostra e conclus\xF5es antes da emiss\xE3o.",
        agentId: "technical_consistency_auditor",
        priority: "critica",
        dependencies: ["audit_sources", "audit_calc"],
        toolsPlanned: ["auditValuation", "checkTechnicalCompliance", "inspectDossierCompleteness"],
        approvalRequired: true,
        approvalActionType: "report_emission",
        input: { propertyId: params.propertyId }
      }
    ];
  }
  if (params.workflowType === "pending_explanation") {
    return [
      {
        localKey: "cos_diag",
        title: `Diagn\xF3stico de pend\xEAncias${label}`,
        description: "Consolida lacunas do dossi\xEA, prontid\xE3o normativa e bloqueios ativos.",
        agentId: CHIEF_OF_STAFF_ID,
        priority: "media",
        dependencies: [],
        toolsPlanned: ["inspectDossierCompleteness", "retrieveGroundedEvidence"],
        input: { propertyId: params.propertyId, prompt: params.userPrompt }
      }
    ];
  }
  return [
    {
      localKey: "step_01_cos_intake",
      title: `Recep\xE7\xE3o e triagem executiva${label}`,
      description: "Chief of Staff identifica o im\xF3vel, dossi\xEA e objetivo da avalia\xE7\xE3o completa.",
      agentId: CHIEF_OF_STAFF_ID,
      priority: "critica",
      dependencies: [],
      toolsPlanned: ["inspectDossierCompleteness"],
      input: { prompt: params.userPrompt, propertyId: params.propertyId }
    },
    {
      localKey: "step_02_director_plan",
      title: `Diretrizes t\xE9cnicas e plano de trabalho${label}`,
      description: "Diretor T\xE9cnico define prioridades, crit\xE9rios e dispara frentes paralelas departamentais.",
      agentId: TECHNICAL_DIRECTOR_ID,
      parentLocalKey: "step_01_cos_intake",
      priority: "critica",
      dependencies: ["step_01_cos_intake"],
      toolsPlanned: ["inspectDossierCompleteness", "listMarketProviders"],
      input: { propertyId: params.propertyId }
    },
    // --- FRENTES PARALELAS INDEPENDENTES ---
    {
      localKey: "step_03_documentation",
      title: `Verifica\xE7\xE3o documental e evid\xEAncias${label}`,
      description: "Departamento 03 audita documentos, metadados, lacunas e proced\xEAncia.",
      agentId: "documentation_lead",
      parentLocalKey: "step_02_director_plan",
      priority: "alta",
      dependencies: ["step_02_director_plan"],
      toolsPlanned: ["analyzePropertyDocument", "inspectDossierCompleteness"],
      input: { propertyId: params.propertyId }
    },
    {
      localKey: "step_04_market_research",
      title: `Pesquisa e classifica\xE7\xE3o de mercado${label}`,
      description: "Departamento 01 geocodifica, consulta fontes reais e normaliza/deduplica compar\xE1veis.",
      agentId: "market_research_lead",
      parentLocalKey: "step_02_director_plan",
      priority: "alta",
      dependencies: ["step_02_director_plan"],
      toolsPlanned: ["geocodeProperty", "searchMarketEvidence", "normalizeMarketData", "analyzeComparable"],
      input: { propertyId: params.propertyId }
    },
    {
      localKey: "step_05_inspection",
      title: `An\xE1lise de vistorias e evid\xEAncias f\xEDsicas${label}`,
      description: "Departamento 05 organiza achados e fotos sem alegar vistoria f\xEDsica n\xE3o realizada.",
      agentId: "inspection_lead",
      parentLocalKey: "step_02_director_plan",
      priority: "alta",
      dependencies: ["step_02_director_plan"],
      toolsPlanned: ["analyzeInspectionEvidence", "inspectDossierCompleteness"],
      input: { propertyId: params.propertyId }
    },
    // --- ETAPAS DEPENDENTES ---
    {
      localKey: "step_06_valuation",
      title: `Engenharia de avalia\xE7\xF5es e c\xE1lculos${label}`,
      description: "Departamento 02 executa e revisa c\xE1lculos com o motor oficial valuationEngine.",
      agentId: "valuation_engineering_lead",
      parentLocalKey: "step_02_director_plan",
      priority: "critica",
      dependencies: ["step_03_documentation", "step_04_market_research"],
      toolsPlanned: ["calculateValuation", "reviewCalculation"],
      approvalRequired: true,
      approvalActionType: "final_calculation",
      input: { propertyId: params.propertyId }
    },
    {
      localKey: "step_07_compliance",
      title: `Verifica\xE7\xE3o normativa e prontid\xE3o${label}`,
      description: "Departamento 04 confere requisitos e aponta limita\xE7\xF5es normativas sem inventar cl\xE1usulas.",
      agentId: "compliance_lead",
      parentLocalKey: "step_02_director_plan",
      priority: "alta",
      dependencies: ["step_03_documentation", "step_06_valuation"],
      toolsPlanned: ["checkTechnicalCompliance", "inspectDossierCompleteness"],
      input: { propertyId: params.propertyId }
    },
    {
      localKey: "step_08_report_draft",
      title: `Prepara\xE7\xE3o da minuta t\xE9cnica e anexos${label}`,
      description: "Departamento 06 estrutura minuta revis\xE1vel e mem\xF3ria de c\xE1lculo (sem emiss\xE3o aut\xF4noma).",
      agentId: "technical_reports_lead",
      parentLocalKey: "step_02_director_plan",
      priority: "alta",
      dependencies: ["step_05_inspection", "step_06_valuation", "step_07_compliance"],
      toolsPlanned: ["prepareTechnicalReport"],
      input: { propertyId: params.propertyId }
    },
    {
      localKey: "step_09_independent_audit",
      title: `Auditoria independente de qualidade${label}`,
      description: "Departamento 07 audita fontes, c\xE1lculos, consist\xEAncia e prontid\xE3o independentemente.",
      agentId: "quality_audit_lead",
      parentLocalKey: "step_02_director_plan",
      priority: "critica",
      dependencies: ["step_04_market_research", "step_06_valuation", "step_07_compliance", "step_08_report_draft"],
      toolsPlanned: ["auditValuation", "reviewCalculation", "checkTechnicalCompliance", "retrieveGroundedEvidence"],
      approvalRequired: true,
      approvalActionType: "report_emission",
      input: {
        propertyId: params.propertyId,
        producedBy: "technical_reports_lead"
      }
    },
    {
      localKey: "step_10_director_consolidation",
      title: `Consolida\xE7\xE3o t\xE9cnica de pend\xEAncias${label}`,
      description: "Diretor T\xE9cnico consolida conclus\xF5es, limita\xE7\xF5es e recomenda\xE7\xF5es para o respons\xE1vel humano.",
      agentId: TECHNICAL_DIRECTOR_ID,
      parentLocalKey: "step_01_cos_intake",
      priority: "critica",
      dependencies: ["step_09_independent_audit"],
      toolsPlanned: ["inspectDossierCompleteness", "checkTechnicalCompliance"],
      input: { propertyId: params.propertyId }
    },
    {
      localKey: "step_11_cos_final_report",
      title: `Apresenta\xE7\xE3o executiva ao respons\xE1vel humano${label}`,
      description: "Chief of Staff apresenta resumo final, pend\xEAncias e aprova\xE7\xF5es necess\xE1rias.",
      agentId: CHIEF_OF_STAFF_ID,
      parentLocalKey: "step_01_cos_intake",
      priority: "alta",
      dependencies: ["step_10_director_consolidation"],
      toolsPlanned: ["retrieveGroundedEvidence"],
      input: { propertyId: params.propertyId }
    }
  ];
}
function verifyAgentTaskAuthorization(params) {
  const { agent, toolsToUse, producerAgentId, isAuditTask } = params;
  if (!agent) {
    return { allowed: false, deniedReason: "Agente n\xE3o encontrado na organiza\xE7\xE3o." };
  }
  if (agent.status !== "hired") {
    return {
      allowed: false,
      deniedReason: `Agente "${agent.name}" n\xE3o est\xE1 ativo (estado atual: ${agent.status}).`
    };
  }
  for (const toolId of toolsToUse) {
    if (!canAgentUseTool(agent, toolId)) {
      return {
        allowed: false,
        deniedReason: `Agente "${agent.name}" n\xE3o possui permiss\xE3o para executar a ferramenta "${toolId}".`
      };
    }
  }
  if (isAuditTask) {
    const auditCheck = validateIndependentAudit(producerAgentId, agent.id);
    if (!auditCheck.allowed) {
      return { allowed: false, deniedReason: auditCheck.reason };
    }
  }
  return { allowed: true };
}

// src/lib/agentDocuments.ts
import { createHash } from "crypto";
var GLOBAL_GUARDRAILS = [
  "REGRAS INEGOCIAVEIS (guardrails globais, aplicam a todos os agentes):",
  "1. O agente e uma inteligencia artificial; nunca simula ser pessoa real nem alega habilitacao profissional (CREA/CAU).",
  "2. Nao inventar fatos, fontes, pre\xE7os, coordenadas, normas, documentos, calculos, vistorias, credenciais ou resultados.",
  "3. Distinguir explicitamente dado original, dado extra\xEDdo, dado normalizado, resultado calculado, recomendacao da IA e decisao humana.",
  "4. Planejamento, execu\xE7\xE3o, conclus\xE3o, falha e aprovacao sao estados distintos. So declarar conclusao apos confirmacao persistida.",
  "5. Nao solicitar novamente informacoes ja disponiveis no dossie.",
  "6. Nao alterar dados originais, excluir, compartilhar externamente ou ampliar permissoes sem autorizacao.",
  "7. Nao assumir responsabilidade tecnica legal nem assinar laudos finais.",
  "8. Informar incertezas, indisponibilidades e limitacoes de forma compreensivel."
].join("\n");
function computeDocumentSha256(content) {
  return createHash("sha256").update(content, "utf8").digest("hex");
}
function makeDocumentId({
  organizationId,
  scope,
  agentId,
  fileName
}) {
  const agentPart = agentId ?? "shared";
  return `awd_${organizationId}_${scope}_${agentPart}_${fileName.replace(/\.[^/.]+$/, "")}`.replace(
    /[^a-zA-Z0-9_\-]/g,
    "_"
  );
}
var DOCUMENT_PRECEDENCE = {
  global_guardrails: 0,
  shared: 1,
  individual: 2,
  official_definition: 3,
  task_context: 4
};
function composeAgentInstructions(params) {
  const parts = [];
  parts.push({
    source: "global_guardrails",
    content: GLOBAL_GUARDRAILS,
    precedence: DOCUMENT_PRECEDENCE.global_guardrails
  });
  for (const doc of params.sharedDocuments) {
    parts.push({
      source: "shared",
      fileName: doc.fileName,
      content: doc.content,
      version: doc.version,
      sha256: doc.sha256,
      precedence: DOCUMENT_PRECEDENCE.shared
    });
  }
  for (const doc of params.individualDocuments) {
    parts.push({
      source: "individual",
      fileName: doc.fileName,
      content: doc.content,
      version: doc.version,
      sha256: doc.sha256,
      precedence: DOCUMENT_PRECEDENCE.individual
    });
  }
  const officialContent = [
    `DEFINICAO OPERACIONAL OFICIAL (${params.officialDefinition.name} \u2014 ${params.officialDefinition.roleTitle})`,
    `Departamento: ${params.officialDefinition.department}`,
    `Status: ${params.officialDefinition.status}`,
    `Versao: ${params.officialDefinition.version}`,
    `Missao: ${params.officialDefinition.mission}`,
    `Ferramentas autorizadas: ${params.officialDefinition.authorizedTools.join(", ") || "nenhuma"}`,
    `Instrucoes espec\xEDficas: ${params.officialDefinition.instructions}`
  ].join("\n");
  parts.push({
    source: "official_definition",
    content: officialContent,
    precedence: DOCUMENT_PRECEDENCE.official_definition
  });
  if (params.taskContext) {
    parts.push({
      source: "task_context",
      content: `CONTEXTO DA TAREFA:
${params.taskContext}`,
      precedence: DOCUMENT_PRECEDENCE.task_context
    });
  }
  parts.sort((a, b) => a.precedence - b.precedence);
  const composedInstruction = parts.map(
    (p) => `=== ${p.source.toUpperCase()}${p.fileName ? ` \u2014 ${p.fileName}` : ""} (versao ${p.version ?? "-"}, hash ${p.sha256 ? p.sha256.slice(0, 12) : "-"}) ===
${p.content}`
  ).join("\n\n");
  const documentVersions = {};
  for (const doc of [
    ...params.sharedDocuments,
    ...params.individualDocuments
  ]) {
    documentVersions[doc.fileName] = {
      version: doc.version ?? 1,
      sha256: doc.sha256 ?? computeDocumentSha256(doc.content)
    };
  }
  return {
    agentId: params.agentId,
    organizationId: params.organizationId,
    parts,
    composedInstruction,
    generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    documentVersions
  };
}
var AgentDocumentCache = class {
  constructor(ttlMs = 5 * 60 * 1e3) {
    this.cache = /* @__PURE__ */ new Map();
    this.ttlMs = ttlMs;
  }
  get(documentId) {
    const entry = this.cache.get(documentId);
    if (!entry) return void 0;
    if (Date.now() - entry.fetchedAt > this.ttlMs) {
      this.cache.delete(documentId);
      return void 0;
    }
    return { content: entry.content, sha256: entry.sha256, version: entry.version };
  }
  set(documentId, content, sha256, version) {
    this.cache.set(documentId, {
      content,
      sha256,
      version,
      fetchedAt: Date.now()
    });
  }
  invalidate(documentId) {
    this.cache.delete(documentId);
  }
  clear() {
    this.cache.clear();
  }
  size() {
    return this.cache.size;
  }
};

// src/lib/dbMappers.ts
function snakeToCamelKey(key) {
  return key.replace(/_([a-z0-9])/g, (_, ch) => ch.toUpperCase());
}
function rowToCamel(row) {
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    if (v === null) continue;
    out[snakeToCamelKey(k)] = v;
  }
  return out;
}

// src/server/agentDocumentStore.ts
init_supabaseAdmin();
var AdminSupabaseUnavailable = class extends Error {
  constructor(message = "Supabase Admin n\xE3o configurado: defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no servidor.") {
    super(message);
    this.name = "AdminSupabaseUnavailable";
  }
};
function isAdminSupabaseAvailable() {
  return isSupabaseAdminConfigured();
}
function getAdminClient() {
  if (!isSupabaseAdminConfigured()) {
    throw new AdminSupabaseUnavailable();
  }
  return getSupabaseAdminClient();
}
function mapDepartmentRow(row) {
  const mapped = rowToCamel(row);
  const { sortOrder, ...rest } = mapped;
  return {
    ...rest,
    order: typeof sortOrder === "number" ? sortOrder : mapped.order ?? 0
  };
}
function mapVersionRow(row) {
  const mapped = rowToCamel(row);
  return {
    ...mapped,
    updatedAt: mapped.updatedAt ?? mapped.createdAt
  };
}
async function listAgentDocuments(orgId, options = {}) {
  const db = getAdminClient();
  let query = db.from("agent_workspace_documents").select("*").eq("organization_id", orgId).order("updated_at", { ascending: false });
  if (options.scope) query = query.eq("scope", options.scope);
  if (options.agentId) query = query.eq("agent_id", options.agentId);
  if (options.limit && Number.isFinite(options.limit) && options.limit > 0) {
    query = query.limit(Math.min(500, Math.floor(options.limit)));
  }
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => rowToCamel(row));
}
async function getAgentDocument(orgId, documentId) {
  const db = getAdminClient();
  const { data, error } = await db.from("agent_workspace_documents").select("*").eq("organization_id", orgId).eq("document_id", documentId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return rowToCamel(data);
}
async function getAgentDocumentByAgentAndFile(orgId, scope, agentId, fileName) {
  const documentId = makeDocumentId({ organizationId: orgId, scope, agentId, fileName });
  return getAgentDocument(orgId, documentId);
}
async function listDocumentVersions(orgId, documentId) {
  const db = getAdminClient();
  const { data, error } = await db.from("agent_document_versions").select("*").eq("organization_id", orgId).eq("document_id", documentId).order("version", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => mapVersionRow(row));
}
async function createDocumentVersion(orgId, input, authorUid) {
  const db = getAdminClient();
  const nowIso2 = (/* @__PURE__ */ new Date()).toISOString();
  const current = await getAgentDocument(orgId, input.documentId);
  const sha256 = computeDocumentSha256(input.content);
  const nextVersion = current ? current.version + 1 : 1;
  const conflict = Boolean(current && current.sha256 !== sha256 && current.content !== input.content);
  const docRow = {
    document_id: input.documentId,
    organization_id: orgId,
    agent_id: current?.agentId ?? null,
    scope: current?.scope ?? "individual",
    file_name: current?.fileName ?? "",
    content: input.content,
    original_path: current?.originalPath ?? "",
    version: nextVersion,
    sha256,
    is_legacy: current?.isLegacy ?? false,
    migrated_at: typeof current?.migratedAt === "string" ? current.migratedAt : null,
    updated_by: authorUid,
    change_note: input.changeNote ?? null,
    updated_at: nowIso2
  };
  const { data: savedDoc, error: docError } = await db.from("agent_workspace_documents").upsert(docRow, { onConflict: "organization_id,document_id" }).select("*").single();
  if (docError) throw new Error(docError.message);
  const versionId = `adv_${orgId}_${input.documentId}_v${nextVersion}`;
  const versionRow = {
    version_id: versionId,
    organization_id: orgId,
    document_id: input.documentId,
    version: nextVersion,
    content: input.content,
    sha256,
    updated_by: authorUid,
    change_note: input.changeNote ?? null,
    created_at: nowIso2
  };
  const { data: savedVersion, error: versionError } = await db.from("agent_document_versions").insert(versionRow).select("*").single();
  if (versionError) throw new Error(versionError.message);
  return {
    document: rowToCamel(savedDoc),
    version: mapVersionRow(savedVersion),
    _conflict: conflict
  };
}
async function restoreDocumentVersion(orgId, documentId, version, authorUid) {
  const db = getAdminClient();
  const nowIso2 = (/* @__PURE__ */ new Date()).toISOString();
  const [currentRes, versionRes] = await Promise.all([
    db.from("agent_workspace_documents").select("*").eq("organization_id", orgId).eq("document_id", documentId).maybeSingle(),
    db.from("agent_document_versions").select("*").eq("organization_id", orgId).eq("document_id", documentId).eq("version", version).maybeSingle()
  ]);
  if (currentRes.error) throw new Error(currentRes.error.message);
  if (versionRes.error) throw new Error(versionRes.error.message);
  if (!currentRes.data) throw new Error("Documento nao encontrado.");
  if (!versionRes.data) throw new Error("Versao solicitada nao encontrada.");
  const current = rowToCamel(currentRes.data);
  const target = mapVersionRow(versionRes.data);
  const nextVersion = current.version + 1;
  const sha256 = computeDocumentSha256(target.content);
  const changeNote = `Restaurado da versao ${version} (hash ${target.sha256.slice(0, 12)})`;
  const { data: updated, error: updateError } = await db.from("agent_workspace_documents").update({
    content: target.content,
    version: nextVersion,
    sha256,
    updated_at: nowIso2,
    updated_by: authorUid,
    change_note: changeNote
  }).eq("organization_id", orgId).eq("document_id", documentId).select("*").single();
  if (updateError) throw new Error(updateError.message);
  await db.from("agent_document_versions").insert({
    version_id: `adv_${orgId}_${documentId}_v${nextVersion}`,
    organization_id: orgId,
    document_id: documentId,
    version: nextVersion,
    content: target.content,
    sha256,
    updated_by: authorUid,
    change_note: changeNote,
    created_at: nowIso2
  });
  return rowToCamel(updated);
}
async function getAgentRecord(orgId, agentId) {
  const db = getAdminClient();
  const { data, error } = await db.from("agents").select("*").eq("organization_id", orgId).eq("id", agentId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return rowToCamel(data);
}
async function listAgentRecords(orgId) {
  const db = getAdminClient();
  const { data, error } = await db.from("agents").select("*").eq("organization_id", orgId).limit(200);
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => rowToCamel(row));
}
async function listAgentDepartments(_orgId) {
  const db = getAdminClient();
  const { data, error } = await db.from("agent_departments").select("*").order("sort_order", { ascending: true }).limit(50);
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => mapDepartmentRow(row));
}

// src/server/agentNvidiaClient.ts
init_marketResearch();
var NVIDIA_DEFAULT_BASE_URL = "https://integrate.api.nvidia.com/v1";
var NVIDIA_PRIMARY_MODEL = "nvidia/nemotron-3.5-super-vl-120b-a12b";
var NVIDIA_FAST_MODEL = "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning";
function getNvidiaProviderInfo(env2 = process.env) {
  const baseUrl = (env2.NVIDIA_BASE_URL?.trim() || NVIDIA_DEFAULT_BASE_URL).replace(/\/+$/, "");
  let host = "integrate.api.nvidia.com";
  try {
    host = new URL(baseUrl).hostname;
  } catch {
  }
  return {
    provider: "nvidia_nim",
    configured: Boolean(env2.NVIDIA_API_KEY?.trim()),
    primaryModel: env2.NVIDIA_PRIMARY_MODEL?.trim() || NVIDIA_PRIMARY_MODEL,
    fastModel: env2.NVIDIA_FAST_FALLBACK_MODEL?.trim() || NVIDIA_FAST_MODEL,
    endpointHost: host,
    geminiFallbackEnabled: false
  };
}
async function callNvidiaAgentModel(params) {
  const env2 = params.env ?? process.env;
  const apiKey = env2.NVIDIA_API_KEY?.trim();
  const baseUrl = (env2.NVIDIA_BASE_URL?.trim() || NVIDIA_DEFAULT_BASE_URL).replace(/\/+$/, "");
  const primaryModel = env2.NVIDIA_PRIMARY_MODEL?.trim() || NVIDIA_PRIMARY_MODEL;
  const fastModel = env2.NVIDIA_FAST_FALLBACK_MODEL?.trim() || NVIDIA_FAST_MODEL;
  const timeoutMs = Math.max(4e3, Math.min(5e4, params.timeoutMs ?? 24e3));
  const t0 = Date.now();
  if (!apiKey) {
    return {
      status: "not_configured",
      usedFastFallback: false,
      elapsedMs: Date.now() - t0,
      error: "NVIDIA_API_KEY n\xE3o configurada neste ambiente do servidor."
    };
  }
  const endpoint = validateSafeOutboundHttpsUrl(`${baseUrl}/chat/completions`);
  if (!endpoint) {
    return {
      status: "failed",
      usedFastFallback: false,
      elapsedMs: Date.now() - t0,
      error: "Endpoint NVIDIA NIM bloqueado pela pol\xEDtica de sa\xEDda HTTPS."
    };
  }
  const modelsToTry = [primaryModel, ...fastModel && fastModel !== primaryModel ? [fastModel] : []];
  let lastError = "Falha ao consultar NVIDIA NIM.";
  for (let i = 0; i < modelsToTry.length; i++) {
    const model = modelsToTry[i];
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const bodyPayload = {
        model,
        messages: [
          { role: "system", content: params.systemInstruction },
          { role: "user", content: params.userPrompt }
        ],
        temperature: 0.15,
        max_tokens: 2048,
        stream: false,
        chat_template_kwargs: { enable_thinking: false }
      };
      if (params.expectJson) {
        bodyPayload.response_format = { type: "json_object" };
      }
      const res = await fetch(endpoint.toString(), {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          Accept: "application/json"
        },
        body: JSON.stringify(bodyPayload),
        redirect: "error",
        signal: controller.signal
      });
      if (!res.ok) {
        lastError = `NVIDIA NIM HTTP ${res.status} (${model}).`;
        continue;
      }
      const payload = await res.json();
      const raw = payload.choices?.[0]?.message?.content;
      const text = typeof raw === "string" ? raw.trim() : Array.isArray(raw) ? raw.map((part) => typeof part?.text === "string" ? part.text : "").join("\n").trim() : "";
      if (!text) {
        lastError = `NVIDIA NIM retornou resposta vazia (${model}).`;
        continue;
      }
      if (params.expectJson) {
        const parsed = safeParseJsonObjectStrict(text);
        if (!parsed) {
          lastError = `NVIDIA NIM retornou JSON inv\xE1lido (${model}).`;
          continue;
        }
        return {
          status: "success",
          text,
          parsedJson: parsed,
          model,
          usedFastFallback: i > 0,
          elapsedMs: Date.now() - t0
        };
      }
      return {
        status: "success",
        text,
        model,
        usedFastFallback: i > 0,
        elapsedMs: Date.now() - t0
      };
    } catch (err) {
      lastError = err instanceof Error && err.name === "AbortError" ? `Tempo limite excedido no NVIDIA NIM (${model}).` : err instanceof Error ? err.message.slice(0, 200) : "Erro desconhecido no gateway NVIDIA NIM.";
    } finally {
      clearTimeout(timer);
    }
  }
  return {
    status: "failed",
    usedFastFallback: modelsToTry.length > 1,
    elapsedMs: Date.now() - t0,
    error: lastError
  };
}

// src/data/normativeReferences.ts
var NORMATIVE_REFERENCES = [
  {
    code: "ABNT NBR 14653-1",
    title: "Avalia\xE7\xE3o de bens \u2014 Parte 1: Procedimentos gerais",
    edition: "Edi\xE7\xE3o vigente (refer\xEAncia estrutural 2019 \u2014 verificar revis\xE3o)",
    scope: "Diretrizes gerais, terminologia, etapas de vistoria, coleta de dados, escolha de metodologia e apresenta\xE7\xE3o do laudo.",
    applicableModalities: ["avaliacao_urbana", "avaliacao_rural"],
    checklistNotes: [
      "Identifica\xE7\xE3o do solicitante, propriet\xE1rio e finalidade da avalia\xE7\xE3o.",
      "Especifica\xE7\xE3o da data de refer\xEAncia e pressupostos/ressalvas adotados.",
      "Caracteriza\xE7\xE3o f\xEDsica, documental e de entorno do bem avaliando.",
      "Justificativa t\xE9cnica da metodologia empregada."
    ],
    copyrightNotice: "Par\xE2metros estruturais resumidos. Texto integral protegido pela ABNT \u2014 n\xE3o reproduzido."
  },
  {
    code: "ABNT NBR 14653-2",
    title: "Avalia\xE7\xE3o de bens \u2014 Parte 2: Im\xF3veis urbanos",
    edition: "Edi\xE7\xE3o vigente (refer\xEAncia estrutural 2011 \u2014 verificar revis\xE3o)",
    scope: "Procedimentos para im\xF3veis urbanos, tratamento por fatores e infer\xEAncia estat\xEDstica, enquadramento de fundamenta\xE7\xE3o e precis\xE3o.",
    applicableModalities: ["avaliacao_urbana"],
    checklistNotes: [
      "Pesquisa de mercado com identifica\xE7\xE3o completa das fontes e datas de coleta.",
      "An\xE1lise de dados inconsistentes e saneamento justificado.",
      "Verifica\xE7\xE3o de pressupostos estat\xEDsticos (R\xB2, F, p-valores e res\xEDduos) antes da infer\xEAncia.",
      "Apresenta\xE7\xE3o do intervalo de confian\xE7a e campo de arb\xEDtrio quando aplic\xE1veis."
    ],
    copyrightNotice: "Par\xE2metros estruturais resumidos. Texto integral protegido pela ABNT \u2014 n\xE3o reproduzido."
  },
  {
    code: "ABNT NBR 14653-3",
    title: "Avalia\xE7\xE3o de bens \u2014 Parte 3: Im\xF3veis rurais",
    edition: "Edi\xE7\xE3o vigente (refer\xEAncia estrutural 2019 \u2014 verificar revis\xE3o)",
    scope: "Procedimentos para im\xF3veis rurais, classifica\xE7\xE3o de capacidade de uso da terra, benfeitorias, culturas e acesso.",
    applicableModalities: ["avaliacao_rural"],
    checklistNotes: [
      "Descri\xE7\xE3o de acesso, localiza\xE7\xE3o geogr\xE1fica, relevo e recursos h\xEDdricos.",
      "Identifica\xE7\xE3o de \xE1reas \xFAteis, APP, reserva legal e benfeitorias reprodutivas/n\xE3o reprodutivas.",
      "Adequa\xE7\xE3o das amostras comparativas quanto a regi\xE3o geoecon\xF4mica e aptid\xE3o agr\xEDcola.",
      "Discrimina\xE7\xE3o de terra nua e benfeitorias no m\xE9todo evolutivo quando aplic\xE1vel."
    ],
    copyrightNotice: "Par\xE2metros estruturais resumidos. Texto integral protegido pela ABNT \u2014 n\xE3o reproduzido."
  },
  {
    code: "ABNT NBR 13752",
    title: "Per\xEDcias de engenharia na constru\xE7\xE3o civil",
    edition: "Edi\xE7\xE3o vigente (refer\xEAncia estrutural 2024 \u2014 verificar revis\xE3o)",
    scope: "Diretrizes para vistorias, exames, constata\xE7\xF5es, an\xE1lise comparativa de conformidade, causalidade e per\xEDcias.",
    applicableModalities: [
      "vistoria_constatacao",
      "vistoria_conformidade",
      "vistoria_causalidade",
      "exame_tecnico",
      "pericia"
    ],
    checklistNotes: [
      "Distin\xE7\xE3o rigorosa entre constata\xE7\xE3o objetiva (fato observado) e hip\xF3tese t\xE9cnica.",
      "Registro fotogr\xE1fico datado, numerado e vinculado aos ambientes e ocorr\xEAncias.",
      "Identifica\xE7\xE3o de participantes da dilig\xEAncia e limita\xE7\xF5es de acesso.",
      "Resposta fundamentada aos quesitos e recomenda\xE7\xF5es t\xE9cnicas quando aplic\xE1veis."
    ],
    copyrightNotice: "Par\xE2metros estruturais resumidos. Texto integral protegido pela ABNT \u2014 n\xE3o reproduzido."
  }
];

// src/server/agentTools.ts
init_dossierIntelligence();
init_marketResearchEngine();
init_valuationEngine();
init_geocodeService();
init_marketResearch();
init_ragEngine();
init_knowledgeRetrieval();

// src/server/knowledgeLegalRetrieval.ts
init_ragEngine();

// src/server/knowledgeLegalStore.ts
init_supabaseAdmin();
var KnowledgeLegalStoreUnavailable = class extends Error {
  constructor(message = "Supabase Admin n\xE3o configurado para a Biblioteca Jur\xEDdica.") {
    super(message);
    this.name = "KnowledgeLegalStoreUnavailable";
  }
};
function requireAdmin2() {
  if (!isSupabaseAdminConfigured()) {
    throw new KnowledgeLegalStoreUnavailable();
  }
  return getSupabaseAdminClient();
}
function rowToCamel3(row) {
  const mapped = {};
  for (const [key, value] of Object.entries(row)) {
    const camel = key.replace(/_([a-z])/g, (_match, letter) => letter.toUpperCase());
    mapped[camel] = value;
  }
  return mapped;
}
async function searchKnowledgeLegalChunks(opts) {
  const db = requireAdmin2();
  let query = db.from("knowledge_legal_chunks").select(
    `*,
      document:knowledge_legal_documents(
        id, titulo, tipo_ato, numero_ato, ano_ato, ementa, autor_orgao,
        juriscao, uf, data_publicacao, data_vigencia, versao, situacao,
        texto_consolidado, url_original, sha256, status_processamento,
        condicoes_uso, indexado_em
      )`
  );
  if (opts.sourceId) query = query.eq("document_id", opts.sourceId);
  if (opts.tipoAto) query = query.eq("document:knowledge_legal_documents.tipo_ato", opts.tipoAto);
  if (opts.juriscao) {
    query = query.eq("document:knowledge_legal_documents.juriscao", opts.juriscao);
  }
  if (opts.uf) query = query.eq("document:knowledge_legal_documents.uf", opts.uf);
  if (opts.tribunal) {
    query = query.ilike("document:knowledge_legal_documents.tribunal", `%${opts.tribunal}%`);
  }
  if (opts.assuntoJuridico) {
    query = query.filter("document:knowledge_legal_documents.assunto_juridico", "cs", `{${opts.assuntoJuridico}}`);
  }
  if (opts.ramoDireito) {
    query = query.filter("document:knowledge_legal_documents.ramo_direito", "cs", `{${opts.ramoDireito}}`);
  }
  if (opts.situacao) {
    query = query.eq("document:knowledge_legal_documents.situacao", opts.situacao);
  }
  if (opts.textoConsolidado !== void 0) {
    query = query.eq("document:knowledge_legal_documents.texto_consolidado", opts.textoConsolidado);
  }
  query = query.order("criado_em", { ascending: false });
  if (opts.limit && Number.isFinite(opts.limit) && opts.limit > 0) {
    query = query.limit(Math.min(5e3, Math.floor(opts.limit)));
  }
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => {
    const mapped = rowToCamel3(
      row
    );
    return {
      ...mapped,
      document: mapped.document ? mapped.document : {}
    };
  });
}

// src/server/knowledgeLegalRetrieval.ts
function recordFromLegalChunk(chunk) {
  const dispositivo = [
    chunk.artigo ? `Art. ${chunk.artigo}` : null,
    chunk.paragrafo ? `\xA7${chunk.paragrafo}` : null,
    chunk.inciso ? `Inciso ${chunk.inciso}` : null,
    chunk.alinea ? `Al\xEDnea ${chunk.alinea}` : null
  ].filter(Boolean).join(" - ");
  const pagina = chunk.pagina ? ` | P\xE1gina: ${chunk.pagina}` : "";
  return {
    id: `legal:${chunk.id}`,
    sourceType: "knowledge_document",
    sourceName: chunk.document.autor_orgao || "Acervo jur\xEDdico LaudoImob",
    title: [
      chunk.document.titulo,
      chunk.document.numero_ato ? ` (${chunk.document.numero_ato}/${chunk.document.ano_ato ?? ""})` : ""
    ].filter(Boolean).join(""),
    content: [
      chunk.document.titulo,
      dispositivo,
      pagina,
      chunk.conteudo.slice(0, 1800)
    ].filter(Boolean).join(" | "),
    dataNature: void 0,
    propertyCategory: void 0,
    propertyType: void 0,
    isDemo: false
  };
}
async function searchLegalKnowledge(input) {
  const topK = Math.max(1, Math.min(30, input.topK ?? 10));
  const chunks = await searchKnowledgeLegalChunks({
    categoria: input.categoria,
    tipoAto: input.tipoAto,
    juriscao: input.juriscao,
    uf: input.uf,
    tribunal: input.tribunal,
    assuntoJuridico: input.assuntoJuridico,
    ramoDireito: input.ramoDireito,
    situacao: input.situacao,
    textoConsolidado: input.textoConsolidado,
    sourceId: input.sourceId,
    limit: 2e3
  });
  if (chunks.length === 0) {
    return {
      chunks: [],
      mode: "vazio",
      totalConsidered: 0,
      warnings: ["Nenhum trecho jur\xEDdico indexado encontrado para os filtros informados."]
    };
  }
  const byId = /* @__PURE__ */ new Map();
  const records = [];
  for (const chunk of chunks) {
    byId.set(`legal:${chunk.id}`, chunk);
    records.push(recordFromLegalChunk(chunk));
  }
  const rag = await retrieveGroundedEvidence(records, {
    query: input.query,
    topK,
    excludeDemo: true
  });
  const results = [];
  for (const chunk of rag.chunks) {
    const base = byId.get(chunk.id);
    if (!base) continue;
    const doc = base.document;
    const dispositivo = [
      base.artigo ? `Art. ${base.artigo}` : null,
      base.paragrafo ? `\xA7${base.paragrafo}` : null,
      base.inciso ? `Inciso ${base.inciso}` : null,
      base.alinea ? `Al\xEDnea ${base.alinea}` : null
    ].filter(Boolean).join(" - ");
    results.push({
      id: base.id,
      documentId: String(doc.id ?? ""),
      documentTitulo: String(doc.titulo ?? ""),
      tipoAto: doc.tipo_ato ?? "outro",
      numeroAto: doc.numero_ato ?? void 0,
      anoAto: doc.ano_ato ?? void 0,
      ementa: doc.ementa ?? void 0,
      autorOrgao: doc.autor_orgao ?? void 0,
      juriscao: doc.juriscao ?? "federal",
      uf: doc.uf ?? void 0,
      dataPublicacao: doc.data_publicacao ?? void 0,
      dataVigencia: doc.data_vigencia ?? void 0,
      versao: doc.versao ?? void 0,
      situacao: doc.situacao ?? "vigente",
      artigo: base.artigo ?? void 0,
      paragrafo: base.paragrafo ?? void 0,
      inciso: base.inciso ?? void 0,
      alinea: base.alinea ?? void 0,
      pagina: base.pagina ?? void 0,
      conteudo: chunk.content,
      score: chunk.score,
      lexicalScore: chunk.lexicalScore,
      vectorScore: chunk.vectorScore,
      fonte: chunk.sourceName,
      urlOriginal: String(doc.url_original ?? ""),
      metadados: {
        sha256: doc.sha256 ?? void 0,
        condicoesUso: doc.condicoes_uso ?? void 0,
        ordem: base.ordem,
        dispositivo,
        ...base.metadados
      }
    });
  }
  return {
    chunks: results,
    mode: rag.mode,
    totalConsidered: rag.totalConsidered,
    embeddingModel: rag.embeddingModel,
    rerankModel: rag.rerankModel,
    warnings: rag.warnings
  };
}

// src/server/agentTools.ts
function classifyPriceNature(input) {
  if (input.isUserProvided) return "informacao_usuario";
  if (input.dataNature === "transacao" || input.transactionType === "transacao") {
    return "valor_transacionado";
  }
  if (input.dataNature === "cadastro_imobiliario") {
    return "valor_fiscal_cadastral";
  }
  if (input.dataNature === "estatistica_agregada" || input.dataNature === "outra_referencia") {
    return "estimativa";
  }
  return "preco_anunciado";
}
async function runAuthorizedAgentTool(toolId, ctx, args = {}) {
  const prop = ctx.property;
  const docs = ctx.documents ?? [];
  const evs = ctx.evidence ?? [];
  const samples = ctx.samples ?? [];
  const cands = ctx.candidates ?? [];
  const calcs = ctx.calculations ?? [];
  const findings = ctx.findings ?? [];
  const photos = ctx.photos ?? [];
  switch (toolId) {
    case "listMarketProviders": {
      const providers = listMarketProviderStatuses(prop?.city, prop?.state);
      const activeCount = providers.filter((p) => p.configured).length;
      return {
        toolId,
        ok: true,
        summary: `${activeCount} de ${providers.length} provedor(es) de pesquisa habilitado(s) neste ambiente.`,
        data: { providers },
        sources: providers.map((p) => p.name),
        limitations: providers.filter((p) => !p.configured).map((p) => `${p.name}: ${p.limitations || "indispon\xEDvel sem credencial/configura\xE7\xE3o"}`)
      };
    }
    case "geocodeProperty": {
      if (!prop) {
        return {
          toolId,
          ok: false,
          summary: "Nenhum im\xF3vel selecionado para geocodifica\xE7\xE3o.",
          data: {},
          sources: [],
          limitations: ["Im\xF3vel n\xE3o informado no contexto da tarefa."]
        };
      }
      const res = await lookupAndGeocodeBrazilianAddress({
        zipCode: prop.zipCode,
        street: prop.street || prop.address,
        streetNumber: prop.streetNumber,
        neighborhood: prop.neighborhood,
        city: prop.city,
        state: prop.state
      });
      return {
        toolId,
        ok: Boolean(res.latitude && res.longitude) || Boolean(res.normalizedAddress),
        summary: res.latitude && res.longitude ? `Endere\xE7o geocodificado com precis\xE3o "${res.precision}" (${res.sources.join(", ") || "servi\xE7o p\xFAblico"}).` : "N\xE3o foi poss\xEDvel obter coordenadas exatas para o endere\xE7o informado.",
        data: res,
        sources: res.sources.length > 0 ? res.sources : ["ViaCEP/BrasilAPI/IBGE/Nominatim"],
        limitations: res.warnings ?? []
      };
    }
    case "searchMarketEvidence": {
      if (!prop) {
        return {
          toolId,
          ok: false,
          summary: "Im\xF3vel ausente para execu\xE7\xE3o da pesquisa de mercado.",
          data: {},
          sources: [],
          limitations: ["Selecione um im\xF3vel antes de pesquisar compar\xE1veis."]
        };
      }
      const loc = hasSufficientLocationForSearch(prop);
      if (!loc.sufficient) {
        return {
          toolId,
          ok: false,
          summary: `Localiza\xE7\xE3o insuficiente para pesquisa autom\xE1tica: ${loc.missing.join(", ")}.`,
          data: { missing: loc.missing },
          sources: [],
          limitations: [`Complete os campos obrigat\xF3rios: ${loc.missing.join(", ")}.`]
        };
      }
      const built = buildSearchCriteriaFromProperty(prop);
      const searchRes = await executeMarketSearch(built.criteria);
      const segregated = searchRes.candidates.map((c) => ({
        id: c.id,
        title: c.title,
        sourceName: c.sourceName,
        priceNature: classifyPriceNature({
          dataNature: c.dataNature,
          transactionType: c.transactionType,
          sourceName: c.sourceName
        }),
        totalPrice: c.totalPrice,
        area: c.area,
        unitPrice: c.unitPrice,
        distanceKm: c.distanceKm,
        comparabilityScore: c.comparabilityScore,
        collectedAt: c.collectedAt,
        listingUrl: c.listingUrl
      }));
      return {
        toolId,
        ok: true,
        summary: `Pesquisa executada (${searchRes.lifecycleStatus}): ${searchRes.candidates.length} refer\xEAncia(s) coletada(s) de fontes reais.`,
        data: {
          searchId: searchRes.searchId,
          lifecycleStatus: searchRes.lifecycleStatus,
          counts: searchRes.counts,
          coverageNote: searchRes.coverageNote,
          providersQueried: searchRes.providersQueried,
          segregatedCandidates: segregated.slice(0, 25)
        },
        sources: searchRes.providersQueried.map((p) => p.name),
        limitations: searchRes.warnings
      };
    }
    case "normalizeMarketData": {
      const built = prop ? buildSearchCriteriaFromProperty(prop).criteria : void 0;
      if (!built) {
        return {
          toolId,
          ok: true,
          summary: `${cands.length} candidato(s) j\xE1 registrados (sem crit\xE9rios do im\xF3vel para re-pontua\xE7\xE3o).`,
          data: { count: cands.length },
          sources: ["marketResearchEngine"],
          limitations: ["Im\xF3vel avaliando n\xE3o fornecido para re-pontua\xE7\xE3o espacial."]
        };
      }
      const rescored = cands.map(
        (c) => normalizeAndScoreCandidate(
          {
            providerId: c.providerId,
            sourceName: c.sourceName,
            externalId: c.externalId,
            listingUrl: c.listingUrl,
            title: c.title,
            description: c.description,
            propertyCategory: c.propertyCategory,
            propertyType: c.propertyType,
            transactionType: c.transactionType,
            dataNature: c.dataNature,
            totalPrice: c.totalPrice,
            area: c.area,
            address: c.address,
            neighborhood: c.neighborhood,
            city: c.city,
            state: c.state,
            latitude: c.latitude,
            longitude: c.longitude,
            bedrooms: c.bedrooms,
            bathrooms: c.bathrooms,
            parkingSpaces: c.parkingSpaces,
            ageYears: c.ageYears,
            standard: c.standard,
            conservation: c.conservation,
            publishedAt: c.publishedAt,
            isDemo: c.isDemo
          },
          built,
          c.searchId,
          "agent_orchestrator"
        )
      );
      const deduped = deduplicateCandidates(rescored);
      const duplicates = deduped.filter((d) => d.isDuplicate).length;
      const byNature = deduped.reduce((acc, item) => {
        const key = classifyPriceNature({
          dataNature: item.dataNature,
          transactionType: item.transactionType,
          sourceName: item.sourceName
        });
        acc[key] = (acc[key] ?? 0) + 1;
        return acc;
      }, {});
      return {
        toolId,
        ok: true,
        summary: `${deduped.length} refer\xEAncia(s) normalizada(s) e deduplicada(s) (${duplicates} duplicidade(s) sinalizada(s)).`,
        data: { total: deduped.length, duplicates, byPriceNature: byNature },
        sources: ["src/engine/marketResearchEngine.ts"],
        limitations: deduped.length === 0 ? ["Nenhum candidato dispon\xEDvel para normaliza\xE7\xE3o."] : []
      };
    }
    case "analyzeComparable": {
      const compatible = cands.filter((c) => {
        if (!prop) return true;
        return isCompatiblePropertyCategory(
          prop.category,
          prop.propertyType,
          c.propertyCategory,
          c.propertyType
        ).compatible;
      });
      const distances = compatible.map((c) => {
        if (prop?.latitude !== void 0 && prop?.longitude !== void 0 && c.latitude !== void 0 && c.longitude !== void 0) {
          return haversineDistanceKm(prop.latitude, prop.longitude, c.latitude, c.longitude);
        }
        return c.distanceKm;
      }).filter((d) => typeof d === "number" && Number.isFinite(d));
      const avgDist = distances.length > 0 ? distances.reduce((a, b) => a + b, 0) / distances.length : void 0;
      return {
        toolId,
        ok: true,
        summary: `${compatible.length} de ${cands.length} candidato(s) tipologicamente compat\xEDvel(is).`,
        data: {
          compatibleCount: compatible.length,
          totalCandidates: cands.length,
          avgDistanceKm: avgDist !== void 0 ? Number(avgDist.toFixed(2)) : void 0
        },
        sources: ["src/engine/marketResearchEngine.ts"],
        limitations: compatible.length < 3 ? ["Menos de 3 compar\xE1veis compat\xEDveis dispon\xEDveis para an\xE1lise estat\xEDstica."] : []
      };
    }
    case "inspectDossierCompleteness": {
      if (!prop) {
        return {
          toolId,
          ok: false,
          summary: "Nenhum im\xF3vel informado para avalia\xE7\xE3o de completude.",
          data: {},
          sources: [],
          limitations: ["Im\xF3vel obrigat\xF3rio para verificar completude do dossi\xEA."]
        };
      }
      const res = evaluateDossierCompleteness({
        property: prop,
        documents: docs,
        evidence: evs,
        jobs: ctx.job ? [ctx.job] : [],
        researchRuns: [],
        researchCandidates: cands,
        samplesCount: samples.filter((s) => !s.excluded).length,
        hasCalculation: calcs.length > 0,
        reports: ctx.report ? [ctx.report] : []
      });
      return {
        toolId,
        ok: true,
        summary: `Completude do dossi\xEA: ${res.completionPct}% (${res.pendingItems.length} pend\xEAncia(s) identificada(s)).`,
        data: {
          completionPct: res.completionPct,
          sections: res.sections,
          pendingItems: res.pendingItems,
          disclaimer: res.disclaimer
        },
        sources: ["src/engine/dossierIntelligence.ts"],
        limitations: res.pendingItems.slice(0, 10)
      };
    }
    case "analyzePropertyDocument": {
      const pending = docs.filter((d) => d.conferenceStatus === "pendente");
      const inconsistent = docs.filter((d) => d.conferenceStatus === "inconsistente");
      const verified = docs.filter((d) => d.conferenceStatus === "conferido");
      const metadataOnly = docs.filter((d) => d.storageBackend === "metadata_only");
      return {
        toolId,
        ok: true,
        summary: `${docs.length} documento(s): ${verified.length} conferido(s), ${pending.length} pendente(s), ${inconsistent.length} inconsistente(s).`,
        data: {
          totalDocuments: docs.length,
          verifiedCount: verified.length,
          pendingCount: pending.length,
          inconsistentCount: inconsistent.length,
          metadataOnlyCount: metadataOnly.length,
          evidenceCount: evs.length,
          documents: docs.slice(0, 30).map((d) => ({
            id: d.id,
            name: d.name,
            category: d.category,
            conferenceStatus: d.conferenceStatus,
            storageBackend: d.storageBackend,
            sha256: d.sha256,
            statementNature: d.statementNature
          }))
        },
        sources: docs.map((d) => `${d.name} (${d.id})`),
        limitations: [
          ...metadataOnly.length > 0 ? [`${metadataOnly.length} documento(s) possui(em) apenas metadado sem bin\xE1rio acess\xEDvel.`] : [],
          ...inconsistent.length > 0 ? [`${inconsistent.length} documento(s) sinalizado(s) com inconsist\xEAncia.`] : []
        ]
      };
    }
    case "calculateValuation": {
      const method = (typeof args.method === "string" ? args.method : ctx.job?.valuationMethod) || "comparativo_direto";
      const targetArea = prop?.privateArea || prop?.usefulArea || prop?.builtArea || prop?.landArea || 0;
      const validSamples = samples.filter((s) => !s.excluded && s.totalPrice > 0 && s.area > 0);
      if (method === "evolutivo" && args.evolutivoInput && typeof args.evolutivoInput === "object") {
        const result = runEvolutivo(args.evolutivoInput);
        const inputHash2 = computeInputHash(args.evolutivoInput);
        return {
          toolId,
          ok: true,
          summary: `M\xE9todo Evolutivo calculado pelo motor oficial (hash ${inputHash2}).`,
          data: { method: "evolutivo", inputHash: inputHash2, result },
          sources: ["src/engine/valuationEngine.ts (runEvolutivo)"],
          limitations: ["Resultado depende de valida\xE7\xE3o humana das premissas e custo unit\xE1rio."]
        };
      }
      if (method === "involutivo" && args.involutivoInput && typeof args.involutivoInput === "object") {
        const result = runInvolutivo(args.involutivoInput);
        const inputHash2 = computeInputHash(args.involutivoInput);
        return {
          toolId,
          ok: true,
          summary: `M\xE9todo Involutivo calculado pelo motor oficial (hash ${inputHash2}).`,
          data: { method: "involutivo", inputHash: inputHash2, result },
          sources: ["src/engine/valuationEngine.ts (runInvolutivo)"],
          limitations: ["Requer aprova\xE7\xE3o humana de BDI, despesas e taxa de comercializa\xE7\xE3o."]
        };
      }
      if (method === "capitalizacao_renda" && args.capitalizacaoInput && typeof args.capitalizacaoInput === "object") {
        const result = runCapitalizacaoRenda(args.capitalizacaoInput);
        const inputHash2 = computeInputHash(args.capitalizacaoInput);
        return {
          toolId,
          ok: true,
          summary: `Capitaliza\xE7\xE3o da Renda calculada pelo motor oficial (hash ${inputHash2}).`,
          data: { method: "capitalizacao_renda", inputHash: inputHash2, result },
          sources: ["src/engine/valuationEngine.ts (runCapitalizacaoRenda)"],
          limitations: ["Requer valida\xE7\xE3o humana da taxa de capitaliza\xE7\xE3o e vac\xE2ncia."]
        };
      }
      if (validSamples.length < 3 || targetArea <= 0) {
        return {
          toolId,
          ok: false,
          summary: `Dados insuficientes para c\xE1lculo comparativo: ${validSamples.length} amostra(s) v\xE1lida(s) e \xE1rea-alvo ${targetArea} m\xB2.`,
          data: { validSamplesCount: validSamples.length, targetArea },
          sources: ["src/engine/valuationEngine.ts"],
          limitations: ["S\xE3o necess\xE1rias ao menos 3 amostras v\xE1lidas (n\xE3o exclu\xEDdas, com pre\xE7o e \xE1rea) e \xE1rea-alvo > 0."]
        };
      }
      const useRegression = args.useRegression === true && validSamples.length >= 6;
      const calcResult = useRegression ? runMultipleLinearRegression(validSamples, {
        area: targetArea,
        locationIndex: typeof args.locationIndex === "number" ? args.locationIndex : 3,
        ageYears: prop?.apparentAge ?? 10
      }) : runFactorHomogenization(validSamples, targetArea);
      const inputHash = computeInputHash({
        method: useRegression ? "regressao_linear_multipla" : "homogeneizacao_fatores",
        targetArea,
        sampleIds: validSamples.map((s) => s.id)
      });
      return {
        toolId,
        ok: true,
        summary: `C\xE1lculo oficial conclu\xEDdo (${useRegression ? "Regress\xE3o Linear" : "Homogeneiza\xE7\xE3o por Fatores"}) com ${validSamples.length} amostra(s) (hash ${inputHash}).`,
        data: { method: "comparativo_direto", inputHash, result: calcResult },
        sources: ["src/engine/valuationEngine.ts"],
        limitations: [
          ...calcResult.warnings ?? [],
          "Resultado classificado como c\xE1lculo preliminar at\xE9 aprova\xE7\xE3o formal do respons\xE1vel t\xE9cnico humano."
        ]
      };
    }
    case "reviewCalculation": {
      const latest = calcs[0];
      if (!latest) {
        return {
          toolId,
          ok: false,
          summary: "Nenhuma mem\xF3ria de c\xE1lculo persistida encontrada para revis\xE3o.",
          data: { calculationCount: 0 },
          sources: [],
          limitations: ["Execute ou registre um c\xE1lculo antes de solicitar revis\xE3o estat\xEDstica."]
        };
      }
      const issues = [];
      if (latest.minInterval80 && latest.maxInterval80 && latest.estimatedValue) {
        const ampPct = (latest.maxInterval80 - latest.minInterval80) / latest.estimatedValue * 100;
        const precision = classifyPrecision(ampPct);
        if (ampPct > 40) {
          issues.push(`Amplitude do intervalo (80%) elevada: ${ampPct.toFixed(1)}% (${precision}).`);
        }
        return {
          toolId,
          ok: true,
          summary: `Revis\xE3o do c\xE1lculo v${latest.versionNumber}: amplitude ${ampPct.toFixed(1)}% (${precision}).`,
          data: {
            versionNumber: latest.versionNumber,
            method: latest.method,
            estimatedValue: latest.estimatedValue,
            amplitudePct: Number(ampPct.toFixed(2)),
            precision,
            rSquared: latest.rSquared,
            warnings: latest.warnings ?? [],
            issues
          },
          sources: [`C\xE1lculo v${latest.versionNumber}`, "src/engine/valuationEngine.ts"],
          limitations: issues
        };
      }
      return {
        toolId,
        ok: true,
        summary: `Revis\xE3o estrutural do c\xE1lculo v${latest.versionNumber} conclu\xEDda (sem intervalo de confian\xE7a registrado).`,
        data: {
          versionNumber: latest.versionNumber,
          method: latest.method,
          estimatedValue: latest.estimatedValue,
          warnings: latest.warnings ?? []
        },
        sources: [`C\xE1lculo v${latest.versionNumber}`],
        limitations: ["Intervalo de confian\xE7a 80% n\xE3o dispon\xEDvel nesta vers\xE3o de c\xE1lculo."]
      };
    }
    case "checkTechnicalCompliance": {
      if (!ctx.job || !ctx.report) {
        return {
          toolId,
          ok: true,
          summary: `Cat\xE1logo normativo consultado (${NORMATIVE_REFERENCES.length} refer\xEAncia(s)). Trabalho/laudo n\xE3o vinculados para checagem de emiss\xE3o.`,
          data: {
            normativeReferences: NORMATIVE_REFERENCES.map((n) => ({
              code: n.code,
              title: n.title,
              edition: n.edition,
              scope: n.scope
            }))
          },
          sources: ["src/data/normativeReferences.ts"],
          limitations: [
            "N\xE3o h\xE1 acesso direto \xE0 \xEDntegra licenciada das normas ABNT. O respons\xE1vel t\xE9cnico deve conferir as edi\xE7\xF5es vigentes diretamente na fonte oficial."
          ]
        };
      }
      const readiness = validateReportReadinessForEmission({
        property: prop,
        samples,
        hasSavedCalculation: calcs.length > 0,
        valuationMethod: ctx.job.valuationMethod
      });
      return {
        toolId,
        ok: readiness.ready,
        summary: readiness.ready ? "Requisitos verificados atendidos para encaminhamento \xE0 revis\xE3o humana." : `Prontid\xE3o incompleta: ${readiness.blockers.length} bloqueio(s).`,
        data: {
          readiness,
          normativeReferences: NORMATIVE_REFERENCES.map((n) => ({
            code: n.code,
            edition: n.edition
          }))
        },
        sources: ["src/engine/dossierIntelligence.ts", "src/data/normativeReferences.ts"],
        limitations: [
          ...readiness.blockers,
          "Verifica\xE7\xE3o automatizada n\xE3o substitui avalia\xE7\xE3o normativa integral pelo profissional habilitado (CREA/CAU)."
        ]
      };
    }
    case "analyzeInspectionEvidence": {
      const hasInspection = Boolean(ctx.hasInspectionRecord) || findings.length > 0 || photos.length > 0;
      const constatacoes = findings.filter((f) => f.statementType === "constatacao");
      const hipoteses = findings.filter((f) => f.statementType === "hipotese");
      const critical = findings.filter((f) => f.severity === "critica" || f.severity === "alta");
      return {
        toolId,
        ok: true,
        summary: hasInspection ? `${findings.length} achado(s) (${constatacoes.length} constata\xE7\xE3o(\xF5es), ${hipoteses.length} hip\xF3tese(s)) e ${photos.length} foto(s) organizada(s).` : "Nenhuma vistoria f\xEDsica registrada no sistema para este im\xF3vel.",
        data: {
          physicalInspectionRecorded: hasInspection,
          findingsCount: findings.length,
          constatacoesCount: constatacoes.length,
          hipotesesCount: hipoteses.length,
          criticalCount: critical.length,
          photosCount: photos.length
        },
        sources: [
          ...findings.slice(0, 10).map((f) => `Achado: ${f.room} / ${f.element}`),
          ...photos.slice(0, 10).map((p) => `Foto: ${p.room} \u2014 ${p.caption}`)
        ],
        limitations: [
          ...hasInspection ? ["A an\xE1lise de IA organiza apenas registros e evid\xEAncias fornecidos; n\xE3o realiza vistoria presencial."] : ["Nenhuma vistoria f\xEDsica confirmada nos registros do sistema. N\xE3o presumir inspe\xE7\xE3o presencial."]
        ]
      };
    }
    case "prepareTechnicalReport": {
      const sectionsSummary = {
        imovel: prop ? `${prop.code || prop.id} \u2014 ${prop.title} (${prop.city}/${prop.state})` : "N\xE3o informado",
        documentos: docs.length,
        evidencias: evs.length,
        amostrasValidas: samples.filter((s) => !s.excluded).length,
        calculosRegistrados: calcs.length,
        achadosVistoria: findings.length,
        fotosVistoria: photos.length
      };
      return {
        toolId,
        ok: true,
        summary: "Estrutura preliminar de minuta e mem\xF3ria consolidada preparada para revis\xE3o humana (n\xE3o emitida).",
        data: {
          reportDraftStatus: "aguardando_revisao_humana",
          sectionsSummary,
          emittedAutonomously: false
        },
        sources: ["Dados persistidos do dossi\xEA e trabalho t\xE9cnico"],
        limitations: [
          "Proibido emitir, bloquear ou assinar laudos autonomamente. Aguardando revis\xE3o e assinatura do respons\xE1vel t\xE9cnico."
        ]
      };
    }
    case "auditValuation": {
      const contradictions = [];
      const pendingDocs = docs.filter((d) => d.conferenceStatus === "pendente" || d.conferenceStatus === "inconsistente");
      if (pendingDocs.length > 0) {
        contradictions.push(`${pendingDocs.length} documento(s) ainda pendente(s) ou inconsistente(s).`);
      }
      const unlinkedCands = cands.filter((c) => !c.sourceName || !c.collectedAt);
      if (unlinkedCands.length > 0) {
        contradictions.push(`${unlinkedCands.length} candidato(s) sem identifica\xE7\xE3o completa de fonte ou data.`);
      }
      const demoSamples = samples.filter((s) => s.isDemo);
      if (demoSamples.length > 0) {
        contradictions.push(`${demoSamples.length} amostra(s) marcada(s) como [DEMO] n\xE3o podem compor laudo real.`);
      }
      if (calcs.length === 0) {
        contradictions.push("Nenhum c\xE1lculo oficial persistido encontrado para auditoria num\xE9rica.");
      }
      if (prop && !prop.matricula) {
        contradictions.push("Matr\xEDcula/registro do im\xF3vel n\xE3o informado no cadastro.");
      }
      return {
        toolId,
        ok: true,
        summary: contradictions.length === 0 ? "Auditoria independente sem diverg\xEAncias cr\xEDticas nas verifica\xE7\xF5es automatizadas (revis\xE3o humana ainda obrigat\xF3ria)." : `Auditoria independente identificou ${contradictions.length} ponto(s) de aten\xE7\xE3o para decis\xE3o humana.`,
        data: {
          independentAudit: true,
          contradictions,
          checkedDocuments: docs.length,
          checkedCandidates: cands.length,
          checkedSamples: samples.length,
          checkedCalculations: calcs.length
        },
        sources: ["Auditoria cruzada D07 (documentos, candidatos, amostras e c\xE1lculos)"],
        limitations: [
          "Auditoria automatizada de apoio n\xE3o substitui revis\xE3o t\xE9cnica e responsabilidade legal do avaliador."
        ]
      };
    }
    case "searchKnowledgeBase": {
      const query = typeof args.query === "string" && args.query.trim() ? args.query : void 0;
      if (!query) {
        return {
          toolId,
          ok: false,
          summary: "Informe o termo de busca na base de conhecimento.",
          data: {},
          sources: [],
          limitations: ["Termo de busca obrigat\xF3rio."]
        };
      }
      const tema = typeof args.tema === "string" ? args.tema : void 0;
      const metodo = typeof args.metodo === "string" ? args.metodo : void 0;
      const tipoDocumental = typeof args.tipo_documental === "string" ? args.tipo_documental : void 0;
      const instituicao = typeof args.instituicao === "string" ? args.instituicao : void 0;
      const topK = typeof args.top_k === "number" ? args.top_k : 10;
      try {
        const search = await searchKnowledge({
          query,
          tema,
          metodo,
          tipoDocumental,
          instituicao,
          topK
        });
        return {
          toolId,
          ok: true,
          summary: `Busca na base de conhecimento (${search.mode}): ${search.chunks.length} trecho(s) recuperado(s) de ${search.totalConsidered} registro(s).`,
          data: {
            mode: search.mode,
            totalConsidered: search.totalConsidered,
            chunks: search.chunks.map((c) => ({
              id: c.id,
              documentId: c.documentId,
              documentTitulo: c.documentTitulo,
              instituicao: c.instituicao,
              versao: c.versao,
              tipoDocumental: c.tipoDocumental,
              pagina: c.pagina,
              secao: c.secao,
              subsecao: c.subsecao,
              conteudo: c.conteudo,
              score: c.score,
              fonte: c.fonte
            }))
          },
          sources: search.chunks.map(
            (c) => `${c.documentTitulo} (p. ${c.pagina ?? "?"})`
          ),
          limitations: search.warnings
        };
      } catch (err) {
        return {
          toolId,
          ok: false,
          summary: `Falha na busca na base de conhecimento: ${err instanceof Error ? err.message : "erro desconhecido"}`,
          data: {},
          sources: [],
          limitations: []
        };
      }
    }
    case "searchLegalBase": {
      const query = typeof args.query === "string" && args.query.trim() ? args.query : void 0;
      if (!query) {
        return {
          toolId,
          ok: false,
          summary: "Informe o termo de busca na biblioteca jur\xEDdica.",
          data: {},
          sources: [],
          limitations: ["Termo de busca obrigat\xF3rio."]
        };
      }
      const tipoAto = typeof args.tipo_ato === "string" ? args.tipo_ato : void 0;
      const juriscao = typeof args.juriscao === "string" ? args.juriscao : void 0;
      const uf = typeof args.uf === "string" ? args.uf : void 0;
      const tribunal = typeof args.tribunal === "string" ? args.tribunal : void 0;
      const assuntoJuridico = typeof args.assunto_juridico === "string" ? args.assunto_juridico : void 0;
      const ramoDireito = typeof args.ramo_direito === "string" ? args.ramo_direito : void 0;
      const situacao = typeof args.situacao === "string" ? args.situacao : void 0;
      const textoConsolidado = typeof args.texto_consolidado === "boolean" ? args.texto_consolidado : void 0;
      const topK = typeof args.top_k === "number" ? args.top_k : 10;
      try {
        const search = await searchLegalKnowledge({
          query,
          tipoAto,
          juriscao,
          uf,
          tribunal,
          assuntoJuridico,
          ramoDireito,
          situacao,
          textoConsolidado,
          topK
        });
        return {
          toolId,
          ok: true,
          summary: `Busca jur\xEDdica (${search.mode}): ${search.chunks.length} trecho(s) recuperado(s) de ${search.totalConsidered} registro(s).`,
          data: {
            mode: search.mode,
            totalConsidered: search.totalConsidered,
            chunks: search.chunks.map((c) => ({
              id: c.id,
              documentId: c.documentId,
              documentTitulo: c.documentTitulo,
              tipoAto: c.tipoAto,
              numeroAto: c.numeroAto,
              anoAto: c.anoAto,
              ementa: c.ementa,
              autorOrgao: c.autorOrgao,
              juriscao: c.juriscao,
              uf: c.uf,
              dataPublicacao: c.dataPublicacao,
              dataVigencia: c.dataVigencia,
              versao: c.versao,
              situacao: c.situacao,
              artigo: c.artigo,
              paragrafo: c.paragrafo,
              inciso: c.inciso,
              alinea: c.alinea,
              pagina: c.pagina,
              conteudo: c.conteudo,
              score: c.score,
              fonte: c.fonte,
              urlOriginal: c.urlOriginal
            }))
          },
          sources: search.chunks.map(
            (c) => `${c.documentTitulo} (${c.tipoAto} ${c.numeroAto ?? ""}/${c.anoAto ?? ""})`
          ),
          limitations: search.warnings
        };
      } catch (err) {
        return {
          toolId,
          ok: false,
          summary: `Falha na busca jur\xEDdica: ${err instanceof Error ? err.message : "erro desconhecido"}`,
          data: {},
          sources: [],
          limitations: []
        };
      }
    }
    case "retrieveGroundedEvidence": {
      const query = typeof args.query === "string" && args.query.trim() ? args.query : `${prop?.propertyType || "imovel"} ${prop?.neighborhood || ""} ${prop?.city || ""}`;
      const records = [
        ...docs.map((d) => ({
          id: d.id,
          sourceType: "property_document",
          sourceName: d.sourceOrigin || "Documento do dossi\xEA",
          title: d.name,
          content: `${d.category} | ${d.conferenceStatus} | ${d.notes || ""}`,
          isDemo: d.isDemo
        })),
        ...cands.map((c) => ({
          id: c.id,
          sourceType: "research_candidate",
          sourceName: c.sourceName,
          title: c.title || c.sourceName,
          content: `${c.neighborhood || ""} ${c.city || ""} ${c.description || ""}`,
          dataNature: c.dataNature,
          propertyCategory: c.propertyCategory,
          propertyType: c.propertyType,
          city: c.city,
          state: c.state,
          neighborhood: c.neighborhood,
          totalPrice: c.totalPrice,
          area: c.area,
          unitPrice: c.unitPrice,
          distanceKm: c.distanceKm,
          listingUrl: c.listingUrl,
          collectedAt: c.collectedAt,
          comparabilityScore: c.comparabilityScore,
          isDemo: c.isDemo
        })),
        ...samples.map((s) => ({
          id: s.id,
          sourceType: "market_sample",
          sourceName: s.source,
          title: s.code,
          content: `${s.address || ""} ${s.notes || ""}`,
          propertyCategory: s.propertyCategory,
          propertyType: s.propertyType,
          city: s.city,
          state: s.state,
          neighborhood: s.neighborhood,
          totalPrice: s.totalPrice,
          area: s.area,
          unitPrice: s.unitPrice,
          distanceKm: s.distanceKm,
          listingUrl: s.listingUrl,
          collectedAt: s.collectedAt,
          isDemo: s.isDemo
        }))
      ];
      const rag = await retrieveGroundedEvidence(records, {
        query,
        subjectCategory: prop?.category,
        subjectType: prop?.propertyType,
        subjectCity: prop?.city,
        subjectState: prop?.state,
        subjectNeighborhood: prop?.neighborhood,
        topK: 10
      });
      return {
        toolId,
        ok: true,
        summary: `RAG (${rag.mode}): ${rag.chunks.length} evid\xEAncia(s) recuperada(s) de ${rag.totalConsidered} registro(s).`,
        data: {
          mode: rag.mode,
          totalConsidered: rag.totalConsidered,
          filteredOutByComparability: rag.filteredOutByComparability,
          chunks: rag.chunks.map((c) => ({
            id: c.id,
            title: c.title,
            sourceName: c.sourceName,
            dataNature: c.dataNature,
            score: c.score
          }))
        },
        sources: rag.chunks.map((c) => c.sourceName),
        limitations: rag.warnings
      };
    }
    default: {
      return {
        toolId,
        ok: false,
        summary: `A ferramenta "${toolId}" \xE9 executada diretamente pela camada autenticada de opera\xE7\xF5es do cliente (com valida\xE7\xE3o RBAC e auditoria).`,
        data: {},
        sources: [],
        limitations: ["Execu\xE7\xE3o server-side n\xE3o realiza grava\xE7\xF5es privilegiadas no Supabase PostgreSQL."]
      };
    }
  }
}

// src/types/agents.ts
var AGENT_DOCUMENT_FILE_NAMES = [
  "AGENTS.md",
  "SOUL.md",
  "IDENTITY.md",
  "HEARTBEAT.md",
  "TOOLS.md",
  "MEMORY.md",
  "WORKFLOWS.md"
];
var SHARED_DOCUMENT_FILE_NAMES = [
  "USER.md",
  "PROTOCOLS.md",
  "DECISION_POLICY.md",
  "MEMORY_MODEL.md",
  "GUARDRAILS.md"
];

// src/server/agentApiHandlers.ts
var AGENT_SYSTEM_PROMPT_VERSION = "multiagent-ptbr-v2.0.0";
var agentDocumentCache = new AgentDocumentCache(5 * 60 * 1e3);
var BASE_GUARDRAILS = [
  "Voc\xEA integra o sistema operacional multiagente do Laudo F\xE1cil V2 (BaseT\xE9cnica), especializado em engenharia de avalia\xE7\xF5es (ABNT NBR 14653) e vistorias/per\xEDcias de engenharia (ABNT NBR 13752).",
  "REGRAS INEGOCI\xC1VEIS:",
  "1. Utilize EXCLUSIVAMENTE os dados, resultados de ferramentas e evid\xEAncias fornecidos nesta requisi\xE7\xE3o.",
  "2. NUNCA invente im\xF3veis, pre\xE7os, an\xFAncios, \xE1reas, coordenadas, matr\xEDculas, vistorias, datas, estat\xEDsticas ou textos literais de normas ABNT.",
  '3. Diferencie explicitamente "dado original", "dado extra\xEDdo", "dado normalizado", "resultado calculado", "recomenda\xE7\xE3o da IA" e "decis\xE3o humana".',
  "4. Diferencie sempre pre\xE7o anunciado, valor efetivamente transacionado, valor fiscal/cadastral, estimativa e informa\xE7\xE3o fornecida pelo usu\xE1rio.",
  "5. NUNCA emita, assine ou aprove laudos finais autonomamente; indique claramente quando aprova\xE7\xE3o humana do respons\xE1vel t\xE9cnico (CREA/CAU) \xE9 obrigat\xF3ria.",
  "6. Responda em portugu\xEAs brasileiro profissional, claro, acess\xEDvel e preciso. Use linguagem t\xE9cnica nos relat\xF3rios quando necess\xE1rio, mas explique os termos ao conversar com o usu\xE1rio."
].join("\n");
function sanitizeString(value, maxLen) {
  return typeof value === "string" ? value.trim().slice(0, maxLen) : "";
}
function sanitizeStringList(value, maxItems, maxLen = 180) {
  if (!Array.isArray(value)) return [];
  return value.filter((item) => typeof item === "string" && item.trim().length > 0).map((item) => item.trim().slice(0, maxLen)).slice(0, maxItems);
}
var VALID_TOOL_IDS = /* @__PURE__ */ new Set([
  "searchMarketEvidence",
  "listMarketProviders",
  "analyzeComparable",
  "normalizeMarketData",
  "geocodeProperty",
  "analyzePropertyDocument",
  "inspectDossierCompleteness",
  "calculateValuation",
  "reviewCalculation",
  "checkTechnicalCompliance",
  "analyzeInspectionEvidence",
  "prepareTechnicalReport",
  "auditValuation",
  "retrieveGroundedEvidence",
  "searchKnowledgeBase",
  "searchLegalBase",
  "guideOnboarding",
  "manageOrganization",
  "manageClients",
  "manageProperties",
  "manageJobs",
  "manageDocuments",
  "trackWorkflowStatus"
]);
function sanitizeToolList(value) {
  if (!Array.isArray(value)) return [];
  return value.filter((item) => typeof item === "string" && VALID_TOOL_IDS.has(item));
}
function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
async function handleAgentsCatalog(orgId) {
  let departments = [];
  let agents = [];
  let source = "catalog";
  try {
    [departments, agents] = await Promise.all([
      listAgentDepartments(orgId),
      listAgentRecords(orgId)
    ]);
    if (departments.length > 0 && agents.length > 0) {
      source = "supabase";
    }
  } catch {
    departments = [...PERMANENT_DEPARTMENTS];
    agents = buildInitialOrgAgents([]);
  }
  if (source === "catalog") {
    departments = [...PERMANENT_DEPARTMENTS];
    agents = buildInitialOrgAgents([]);
  }
  const catalog = agents.map((agent) => ({
    ...agent,
    source: source === "supabase" ? "supabase" : "catalog"
  }));
  return {
    constitutionVersion: "1.0.0",
    departments,
    catalog,
    provider: getNvidiaProviderInfo(),
    source
  };
}
async function handleAgentsPlan(body) {
  const prompt = sanitizeString(body.prompt, 4e3);
  if (!prompt) {
    return { status: 400, payload: { error: "Informe uma solicita\xE7\xE3o para planejamento multiagente." } };
  }
  const propertyId = sanitizeString(body.propertyId, 128) || void 0;
  const propertyTitle = sanitizeString(body.propertyTitle, 200) || void 0;
  const requestedWorkflow = sanitizeString(body.workflowType, 60);
  const allowedWorkflows = [
    "full_valuation",
    "market_research",
    "calculation_review",
    "document_check",
    "report_audit",
    "pending_explanation"
  ];
  const workflowType = allowedWorkflows.includes(requestedWorkflow) ? requestedWorkflow : detectWorkflowTypeFromPrompt(prompt);
  const tasks = buildWorkflowPlan({
    workflowType,
    propertyId,
    propertyTitle,
    userPrompt: prompt
  });
  const provider = getNvidiaProviderInfo();
  let plannerMode = "deterministic_workflow";
  let modelVersion = "deterministic-orchestrator-v1";
  let rationale = `Plano estruturado deterministicamente pelo Orquestrador Global para o fluxo "${workflowType}" com ${tasks.length} etapa(s), respeitando depend\xEAncias e port\xF5es de aprova\xE7\xE3o humana.`;
  let providerWarning;
  if (provider.configured) {
    const aiRes = await callNvidiaAgentModel({
      systemInstruction: `${BASE_GUARDRAILS}
${buildAgentSystemInstruction(getAgentDefinition(CHIEF_OF_STAFF_ID))}\\nVoc\xEA est\xE1 planejando a delega\xE7\xE3o. Explique a ordem de trabalho em linguagem simples e n\xE3o afirme que as etapas foram executadas.`,
      userPrompt: JSON.stringify({
        solicitacao: prompt,
        imovel: propertyTitle || propertyId || "n\xE3o especificado",
        fluxoDetectado: workflowType,
        etapasPlanejadas: tasks.map((t) => ({
          key: t.localKey,
          agente: t.agentId,
          titulo: t.title,
          dependencias: t.dependencies,
          ferramentas: t.toolsPlanned
        })),
        instrucao: 'Retorne JSON com {"rationale": "explica\xE7\xE3o t\xE9cnica concisa em portugu\xEAs (m\xE1x 450 caracteres) sobre ordem, frentes paralelas e aprova\xE7\xF5es humanas necess\xE1rias"}.'
      }),
      expectJson: true,
      timeoutMs: 14e3
    });
    if (aiRes.status === "success" && aiRes.parsedJson && typeof aiRes.parsedJson.rationale === "string") {
      plannerMode = "nvidia_nim";
      modelVersion = aiRes.model || provider.primaryModel;
      rationale = sanitizeString(aiRes.parsedJson.rationale, 800);
    } else {
      providerWarning = aiRes.error || "NVIDIA NIM indispon\xEDvel no momento; plano determin\xEDstico aplicado.";
    }
  } else {
    providerWarning = "NVIDIA_API_KEY n\xE3o configurada no servidor; plano estruturado deterministicamente pelo Orquestrador Global.";
  }
  return {
    status: 200,
    payload: {
      workflowType,
      plannerMode,
      modelVersion,
      promptVersion: AGENT_SYSTEM_PROMPT_VERSION,
      rationale,
      providerWarning,
      tasks
    }
  };
}
async function loadAgentDocumentSet(orgId, agentId) {
  const sharedDocs = [];
  const individualDocs = [];
  for (const fileName of SHARED_DOCUMENT_FILE_NAMES) {
    const documentId = `awd_${orgId}_shared_shared_${fileName.replace(/\.[^/.]+$/, "")}`.replace(
      /[^a-zA-Z0-9_\-]/g,
      "_"
    );
    try {
      const doc = await getAgentDocument(orgId, documentId);
      if (doc) {
        sharedDocs.push({ fileName, content: doc.content, version: doc.version, sha256: doc.sha256 });
      }
    } catch {
    }
  }
  for (const fileName of AGENT_DOCUMENT_FILE_NAMES) {
    try {
      const doc = await getAgentDocumentByAgentAndFile(orgId, "individual", agentId, fileName);
      if (doc) {
        individualDocs.push({ fileName, content: doc.content, version: doc.version, sha256: doc.sha256 });
      }
    } catch {
    }
  }
  return { shared: sharedDocs, individual: individualDocs };
}
async function buildAgentExecutionInstruction(orgId, agent, taskContext) {
  const docs = await loadAgentDocumentSet(orgId, agent.id);
  const composition = composeAgentInstructions({
    agentId: agent.id,
    organizationId: orgId,
    sharedDocuments: docs.shared,
    individualDocuments: docs.individual,
    officialDefinition: {
      name: agent.name,
      roleTitle: agent.roleTitle,
      department: agent.departmentId,
      mission: agent.mission,
      authorizedTools: agent.authorizedTools,
      instructions: agent.instructions,
      version: agent.version,
      status: agent.status
    },
    taskContext
  });
  return composition.composedInstruction;
}
function secureBlock(message, code, retryable) {
  return {
    ok: false,
    summary: "Execucao bloqueada por seguranca: " + message,
    output: { authorized: false },
    toolsUsed: [],
    sources: [],
    limitations: [message],
    modelVersion: "policy-guard-v1",
    promptVersion: AGENT_SYSTEM_PROMPT_VERSION,
    dataClassification: "recomendacao_ia",
    needsHumanApproval: false,
    memoryDrafts: [],
    error: { code, message, retryable }
  };
}
async function handleAgentsExecuteTask(body, authCtx) {
  const orgId = authCtx?.orgId;
  if (!orgId) {
    return {
      status: 400,
      payload: { error: "Organizacao nao informada." }
    };
  }
  const taskRaw = isPlainObject(body.task) ? body.task : null;
  if (!taskRaw) {
    return { status: 400, payload: { error: "Objeto task e obrigatorio." } };
  }
  const agentId = sanitizeString(taskRaw.agentId, 128);
  const taskTitle = sanitizeString(taskRaw.title, 220) || "Tarefa multiagente";
  const taskDescription = sanitizeString(taskRaw.description, 1500);
  const toolsPlanned = sanitizeToolList(taskRaw.toolsPlanned);
  const input = isPlainObject(taskRaw.input) ? taskRaw.input : {};
  const producedByAgentId = sanitizeString(taskRaw.producedByAgentId, 128) || sanitizeString(input.producedBy, 128) || void 0;
  let agent = void 0;
  try {
    const record = await getAgentRecord(orgId, agentId);
    agent = record;
  } catch (err) {
    return {
      status: 200,
      payload: secureBlock(
        "Nao foi possivel consultar o cadastro operacional do agente.",
        "SUPABASE_UNAVAILABLE",
        true
      )
    };
  }
  if (!agent) {
    return {
      status: 200,
      payload: secureBlock(
        `Agente "${agentId}" nao encontrado na organizacao "${orgId}".`,
        "AGENT_NOT_FOUND",
        false
      )
    };
  }
  if (agent.status !== "hired") {
    return {
      status: 200,
      payload: secureBlock(
        `Agente "${agent.name}" nao esta ativo (estado atual: ${agent.status}).`,
        "AGENT_NOT_HIRED",
        false
      )
    };
  }
  const authorizedTools = [...agent.authorizedTools];
  for (const toolId of toolsPlanned) {
    if (!authorizedTools.includes(toolId)) {
      return {
        status: 200,
        payload: secureBlock(
          `Agente "${agent.name}" nao possui permissao para executar a ferramenta "${toolId}".`,
          "UNAUTHORIZED_AGENT_OR_TOOL",
          false
        )
      };
    }
  }
  if (producedByAgentId) {
    let producer = void 0;
    try {
      const rec = await getAgentRecord(orgId, producedByAgentId);
      producer = rec;
    } catch {
      return {
        status: 200,
        payload: secureBlock(
          "Nao foi possivel verificar o agente produtor da tarefa.",
          "SUPABASE_UNAVAILABLE",
          true
        )
      };
    }
    if (!producer) {
      return {
        status: 200,
        payload: secureBlock(
          `Agente produtor "${producedByAgentId}" nao encontrado na organizacao.`,
          "PRODUCER_AGENT_NOT_FOUND",
          false
        )
      };
    }
    if (producer.status !== "hired") {
      return {
        status: 200,
        payload: secureBlock(
          `Agente produtor "${producer.name}" nao esta ativo (estado: ${producer.status}).`,
          "PRODUCER_AGENT_NOT_HIRED",
          false
        )
      };
    }
    if (!producer.canDelegateTo || !producer.canDelegateTo.includes(agentId)) {
      return {
        status: 200,
        payload: secureBlock(
          `Agente "${producer.name}" nao esta autorizado a delegar tarefas para "${agent.name}".`,
          "DELEGATION_NOT_AUTHORIZED",
          false
        )
      };
    }
  }
  const isAuditTask = agent.departmentId === "quality_audit" || toolsPlanned.includes("auditValuation");
  const authCheck = verifyAgentTaskAuthorization({
    agent,
    toolsToUse: toolsPlanned,
    producerAgentId: producedByAgentId,
    isAuditTask
  });
  if (!authCheck.allowed || !agent) {
    return {
      status: 200,
      payload: {
        ok: false,
        summary: authCheck.deniedReason || "Execucao negada pela politica de autorizacao.",
        output: { authorized: false },
        toolsUsed: [],
        sources: [],
        limitations: [authCheck.deniedReason || "Agente nao autorizado."],
        modelVersion: "policy-guard-v1",
        promptVersion: AGENT_SYSTEM_PROMPT_VERSION,
        dataClassification: "recomendacao_ia",
        needsHumanApproval: false,
        memoryDrafts: [],
        error: {
          code: "UNAUTHORIZED_AGENT_OR_TOOL",
          message: authCheck.deniedReason || "Autorizacao negada.",
          retryable: false
        }
      }
    };
  }
  let agentInstruction;
  try {
    agentInstruction = await buildAgentExecutionInstruction(orgId, agent, taskDescription);
  } catch {
    agentInstruction = buildAgentSystemInstruction(agent);
  }
  const ctxRaw = isPlainObject(body.context) ? body.context : {};
  const contextSnapshot = {
    property: isPlainObject(ctxRaw.property) ? ctxRaw.property : void 0,
    job: isPlainObject(ctxRaw.job) ? ctxRaw.job : void 0,
    documents: Array.isArray(ctxRaw.documents) ? ctxRaw.documents : [],
    evidence: Array.isArray(ctxRaw.evidence) ? ctxRaw.evidence : [],
    samples: Array.isArray(ctxRaw.samples) ? ctxRaw.samples : [],
    candidates: Array.isArray(ctxRaw.candidates) ? ctxRaw.candidates : [],
    calculations: Array.isArray(ctxRaw.calculations) ? ctxRaw.calculations : [],
    findings: Array.isArray(ctxRaw.findings) ? ctxRaw.findings : [],
    photos: Array.isArray(ctxRaw.photos) ? ctxRaw.photos : [],
    report: isPlainObject(ctxRaw.report) ? ctxRaw.report : void 0,
    hasInspectionRecord: Boolean(ctxRaw.hasInspectionRecord)
  };
  const toolResults = [];
  const toolsUsed = [];
  const allSources = [];
  const allLimitations = [];
  for (const toolId of toolsPlanned) {
    try {
      const res = await runAuthorizedAgentTool(toolId, contextSnapshot, input);
      toolResults.push(res);
      toolsUsed.push(toolId);
      for (const s of res.sources) {
        if (!allSources.includes(s)) allSources.push(s);
      }
      for (const l of res.limitations) {
        if (!allLimitations.includes(l)) allLimitations.push(l);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message.slice(0, 200) : "Erro inesperado na ferramenta.";
      toolResults.push({
        toolId,
        ok: false,
        summary: `Falha ao executar ${toolId}: ${msg}`,
        data: {},
        sources: [],
        limitations: [msg]
      });
      toolsUsed.push(toolId);
      allLimitations.push(`Falha t\xE9cnica em ${toolId}: ${msg}`);
    }
  }
  const deterministicSummary = toolResults.length > 0 ? toolResults.map((r) => `[${r.toolId}] ${r.summary}`).join(" | ") : `Etapa "${taskTitle}" analisada sem ferramentas adicionais configuradas.`;
  let finalSummary = deterministicSummary.slice(0, 1200);
  let aiNarrative;
  let modelVersion = "deterministic-engines-v1";
  const provider = getNvidiaProviderInfo();
  if (provider.configured && toolResults.length > 0) {
    const compactResults = toolResults.map((r) => ({
      toolId: r.toolId,
      ok: r.ok,
      summary: r.summary,
      limitations: r.limitations.slice(0, 6),
      sources: r.sources.slice(0, 6)
    }));
    const aiRes = await callNvidiaAgentModel({
      systemInstruction: `${BASE_GUARDRAILS}
${agentInstruction}`,
      userPrompt: JSON.stringify({
        tarefa: taskTitle,
        descricao: taskDescription,
        resultadosFerramentasReais: compactResults,
        instrucao: "Redija uma s\xEDntese t\xE9cnica concisa (m\xE1x 700 caracteres) baseada EXCLUSIVAMENTE nos resultados das ferramentas reais acima. Aponte pend\xEAncias, limita\xE7\xF5es e se requer aprova\xE7\xE3o humana."
      }),
      expectJson: false,
      timeoutMs: 16e3
    });
    if (aiRes.status === "success" && aiRes.text) {
      aiNarrative = aiRes.text.slice(0, 2e3);
      finalSummary = aiRes.text.slice(0, 1e3);
      modelVersion = aiRes.model || provider.primaryModel;
    } else if (aiRes.error) {
      allLimitations.push(`S\xEDntese NVIDIA NIM indispon\xEDvel (${aiRes.error}); resultado determin\xEDstico oficial preservado.`);
    }
  } else if (!provider.configured) {
    allLimitations.push("NVIDIA_API_KEY ausente neste ambiente: s\xEDntese textual executada apenas pelos motores determin\xEDsticos oficiais.");
  }
  const approvalRequired = Boolean(taskRaw.approvalRequired);
  const approvalActionType = sanitizeString(taskRaw.approvalActionType, 40) || void 0;
  const anyToolOk = toolResults.length === 0 || toolResults.some((r) => r.ok);
  const hasCalcTool = toolsUsed.includes("calculateValuation");
  const dataClassification = hasCalcTool ? "resultado_calculado" : "recomendacao_ia";
  const memoryDrafts = [
    {
      layer: "tarefa",
      dataClassification,
      title: `${agent.name}: ${taskTitle}`.slice(0, 200),
      content: finalSummary.slice(0, 2500),
      provenance: `Ferramentas: ${toolsUsed.join(", ") || "nenhuma"} | Modelo: ${modelVersion}`.slice(0, 380)
    }
  ];
  if (contextSnapshot.property?.id) {
    memoryDrafts.push({
      layer: hasCalcTool ? "avaliacao" : "imovel",
      dataClassification,
      title: `Evid\xEAncia ${agent.roleTitle} \u2014 ${contextSnapshot.property.code || contextSnapshot.property.title}`.slice(0, 200),
      content: finalSummary.slice(0, 2500),
      provenance: `Agente ${agent.id} (${agent.version}) | Tarefa: ${taskTitle}`.slice(0, 380)
    });
  }
  return {
    status: 200,
    payload: {
      ok: anyToolOk,
      summary: finalSummary,
      output: {
        agentId: agent.id,
        agentName: agent.name,
        roleTitle: agent.roleTitle,
        deterministicSummary: deterministicSummary.slice(0, 1500),
        aiNarrative,
        toolResults: toolResults.map((r) => ({
          toolId: r.toolId,
          ok: r.ok,
          summary: r.summary,
          data: r.data,
          sources: r.sources.slice(0, 15),
          limitations: r.limitations.slice(0, 15)
        }))
      },
      toolsUsed,
      sources: allSources.slice(0, 50),
      limitations: allLimitations.slice(0, 30),
      modelVersion,
      promptVersion: AGENT_SYSTEM_PROMPT_VERSION,
      dataClassification,
      needsHumanApproval: approvalRequired,
      approvalActionType,
      auditVerifiedByAgentId: isAuditTask ? agent.id : void 0,
      memoryDrafts,
      error: anyToolOk ? void 0 : {
        code: "TOOL_DATA_INSUFFICIENT",
        message: allLimitations[0] || "Dados insuficientes para concluir todas as ferramentas desta etapa.",
        retryable: false
      }
    }
  };
}
async function handleAgentsChat(body) {
  const message = sanitizeString(body.message, 3e3);
  if (!message) {
    return { status: 400, payload: { error: "Escreva o que voc\xEA precisa organizar, conferir ou analisar." } };
  }
  const suggestedWorkflowType = detectWorkflowTypeFromPrompt(message);
  const propertyTitle = sanitizeString(body.propertyTitle, 200) || void 0;
  const activeCounts = isPlainObject(body.summaryCounts) ? body.summaryCounts : {};
  const recentProjects = sanitizeStringList(body.recentProjects, 8, 220);
  const pendingApprovals = sanitizeStringList(body.pendingApprovals, 8, 220);
  const provider = getNvidiaProviderInfo();
  if (provider.configured) {
    const aiRes = await callNvidiaAgentModel({
      systemInstruction: `${BASE_GUARDRAILS}
${buildAgentSystemInstruction(getAgentDefinition(CHIEF_OF_STAFF_ID))}
Converse com a pessoa, entenda o objetivo, identifique o fluxo adequado e indique uma continuidade \xFAtil. N\xE3o afirme que tarefas foram executadas antes da confirma\xE7\xE3o persistida.`,
      userPrompt: JSON.stringify({
        mensagemUsuario: message,
        imovelContexto: propertyTitle || "organiza\xE7\xE3o (geral)",
        fluxoSugerido: suggestedWorkflowType,
        contadoresPersistidos: activeCounts,
        projetosRecentes: recentProjects,
        aprovacoesPendentes: pendingApprovals
      }),
      expectJson: false,
      timeoutMs: 16e3
    });
    if (aiRes.status === "success" && aiRes.text) {
      return {
        status: 200,
        payload: {
          reply: aiRes.text.slice(0, 3500),
          modelVersion: aiRes.model || provider.primaryModel,
          suggestedWorkflowType,
          providerConfigured: true
        }
      };
    }
    return {
      status: 200,
      payload: {
        reply: [
          `Recebi sua solicita\xE7\xE3o${propertyTitle ? ` para "${propertyTitle}"` : ""}.`,
          `Identifiquei o caminho de trabalho mais adequado: ${suggestedWorkflowType.replace(/_/g, " ")}.`,
          `Aprova\xE7\xF5es humanas pendentes registradas: ${pendingApprovals.length}.`,
          "Ainda n\xE3o iniciei nenhuma tarefa. O plano pode ser conferido e iniciado pelo comando de execu\xE7\xE3o dispon\xEDvel nesta tela."
        ].join("\n\n"),
        modelVersion: "deterministic-chief-of-staff-v1",
        suggestedWorkflowType,
        providerConfigured: true,
        providerWarning: aiRes.error
      }
    };
  }
  return {
    status: 200,
    payload: {
      reply: [
        "Sou o Coordenador Executivo. Neste momento, a an\xE1lise avan\xE7ada est\xE1 indispon\xEDvel, mas posso organizar sua solicita\xE7\xE3o em etapas claras.",
        `Im\xF3vel em foco: ${propertyTitle || "Vis\xE3o geral da organiza\xE7\xE3o"}.`,
        `O caminho recomendado \xE9: "${suggestedWorkflowType.replace(/_/g, " ")}".`,
        pendingApprovals.length > 0 ? `Aprova\xE7\xF5es humanas aguardando decis\xE3o (${pendingApprovals.length}): ${pendingApprovals.join("; ")}.` : "N\xE3o h\xE1 aprova\xE7\xF5es humanas pendentes registradas neste contexto.",
        'Se quiser avan\xE7ar, use "Criar e executar plano" para conferir as etapas e iniciar o trabalho. Nenhuma tarefa foi executada ainda.'
      ].join("\n\n"),
      modelVersion: "deterministic-chief-of-staff-v1",
      suggestedWorkflowType,
      providerConfigured: false,
      providerWarning: "NVIDIA_API_KEY n\xE3o configurada no servidor."
    }
  };
}
function normalizeStepNumber(raw) {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 1 || num > 7) return null;
  return Math.floor(num);
}
function sanitizeAiSuggestions(rawList, currentFields, fallbackList, userMessage) {
  if (!Array.isArray(rawList) || rawList.length === 0) return fallbackList;
  const userLower = userMessage.toLowerCase();
  const out = [];
  for (const item of rawList.slice(0, 12)) {
    if (!isPlainObject(item)) continue;
    const field = sanitizeString(item.field, 40);
    const value = sanitizeString(item.value, 180);
    if (!field || !value || !(field in ONBOARDING_FIELD_LABELS)) continue;
    if (field === "cnpj" || field === "document" || field === "zipCode" || field === "matricula") {
      const valueDigits = value.replace(/\D/g, "");
      const userDigits = userMessage.replace(/\D/g, "");
      if (valueDigits.length > 0 && !userDigits.includes(valueDigits)) continue;
    }
    if (field === "email" && !userLower.includes(value.toLowerCase())) continue;
    const currentValue = currentFields[field] || void 0;
    if (currentValue && currentValue.toLowerCase() === value.toLowerCase()) continue;
    out.push({
      field,
      label: ONBOARDING_FIELD_LABELS[field],
      value,
      currentValue,
      willOverwrite: Boolean(currentValue),
      provenance: "sugerida_ia",
      reason: sanitizeString(item.reason, 180) || "Sugerido a partir da sua mensagem."
    });
  }
  return out.length > 0 ? out : fallbackList;
}
async function handleOnboardingGuide(body, authCtx) {
  const step = normalizeStepNumber(body.step);
  if (!step) {
    return { status: 400, payload: { error: "Etapa de cadastro inv\xE1lida (esperado entre 1 e 7)." } };
  }
  const message = sanitizeString(body.message, 2e3);
  const rawFields = isPlainObject(body.fields) ? body.fields : {};
  const minimalFields = sanitizeOnboardingContext(step, rawFields);
  const guidance = getStepGuidanceMeta(step, minimalFields);
  const deterministicSuggestions = message ? extractStructuredSuggestionsFromText(step, message, minimalFields) : [];
  const guideDef = getAgentDefinition(ONBOARDING_GUIDE_ID);
  const provider = getNvidiaProviderInfo();
  if (message && provider.configured && guideDef) {
    const aiRes = await callNvidiaAgentModel({
      systemInstruction: [
        BASE_GUARDRAILS,
        buildAgentSystemInstruction(guideDef),
        "Voc\xEA est\xE1 operando no painel discreto de apoio ao cadastro inicial (onboarding).",
        "REGRAS ESTRITAS:",
        "1. Nunca invente CPF, CNPJ, endere\xE7o, CEP, matr\xEDcula, e-mail, telefone, \xE1reas ou nomes.",
        '2. S\xF3 inclua um campo em "suggestions" se a informa\xE7\xE3o veio literalmente da mensagem do usu\xE1rio.',
        '3. N\xE3o pe\xE7a novamente campos j\xE1 presentes em "camposJaPreenchidos".',
        '4. Em modo "pre_org", voc\xEA n\xE3o possui acesso a nenhuma organiza\xE7\xE3o.',
        'Responda EXCLUSIVAMENTE em JSON no formato: { "reply": "texto claro e curto em portugu\xEAs", "suggestions": [{ "field": "nome_campo", "value": "valor", "reason": "motivo curto" }] }.'
      ].join("\n"),
      userPrompt: JSON.stringify({
        modo: authCtx.mode,
        etapaAtual: step,
        camposJaPreenchidos: minimalFields,
        lacunasDetectadas: guidance.gaps.map((g) => ({ campo: g.field, severidade: g.severity, msg: g.message })),
        mensagemUsuario: message
      }),
      expectJson: true,
      timeoutMs: 14e3
    });
    if (aiRes.status === "success" && aiRes.parsedJson) {
      const replyText = sanitizeString(aiRes.parsedJson.reply, 2e3) || buildDeterministicOnboardingReply({
        step,
        message,
        fields: minimalFields,
        suggestions: deterministicSuggestions
      });
      const suggestions = sanitizeAiSuggestions(
        aiRes.parsedJson.suggestions,
        minimalFields,
        deterministicSuggestions,
        message
      );
      return {
        status: 200,
        payload: {
          agentId: ONBOARDING_GUIDE_ID,
          agentName: guideDef.name,
          mode: authCtx.mode,
          step,
          reply: replyText,
          conceptTip: guidance.conceptTip,
          quickPrompts: guidance.quickPrompts,
          gaps: guidance.gaps,
          suggestions,
          alreadyFilledFields: guidance.alreadyFilledFields,
          modelVersion: aiRes.model || provider.primaryModel,
          providerConfigured: true
        }
      };
    }
    return {
      status: 200,
      payload: {
        agentId: ONBOARDING_GUIDE_ID,
        agentName: guideDef.name,
        mode: authCtx.mode,
        step,
        reply: buildDeterministicOnboardingReply({
          step,
          message,
          fields: minimalFields,
          suggestions: deterministicSuggestions
        }),
        conceptTip: guidance.conceptTip,
        quickPrompts: guidance.quickPrompts,
        gaps: guidance.gaps,
        suggestions: deterministicSuggestions,
        alreadyFilledFields: guidance.alreadyFilledFields,
        modelVersion: "deterministic-onboarding-guide-v1",
        providerConfigured: true,
        providerWarning: aiRes.error
      }
    };
  }
  return {
    status: 200,
    payload: {
      agentId: ONBOARDING_GUIDE_ID,
      agentName: guideDef?.name ?? "Clara Mendes",
      mode: authCtx.mode,
      step,
      reply: message ? buildDeterministicOnboardingReply({
        step,
        message,
        fields: minimalFields,
        suggestions: deterministicSuggestions
      }) : guidance.welcomeMessage,
      conceptTip: guidance.conceptTip,
      quickPrompts: guidance.quickPrompts,
      gaps: guidance.gaps,
      suggestions: deterministicSuggestions,
      alreadyFilledFields: guidance.alreadyFilledFields,
      modelVersion: "deterministic-onboarding-guide-v1",
      providerConfigured: provider.configured,
      providerWarning: message && !provider.configured ? "NVIDIA_API_KEY n\xE3o configurada no servidor." : void 0
    }
  };
}
var VALID_OPERATION_DOMAINS = /* @__PURE__ */ new Set([
  "organization",
  "clients",
  "properties",
  "jobs",
  "documents",
  "tracking"
]);
var VALID_OPERATION_ACTIONS = /* @__PURE__ */ new Set([
  "get",
  "search",
  "list",
  "list_members",
  "create",
  "update",
  "delete",
  "close_or_emit",
  "update_meta",
  "identify_missing",
  "replace_official",
  "summary",
  "pendings",
  "next_steps"
]);
async function handleOperationalChatInterpret(body) {
  const message = sanitizeString(body.message, 3e3);
  if (!message) {
    return { status: 400, payload: { error: "Escreva a solicita\xE7\xE3o que deseja realizar." } };
  }
  const activeProperty = isPlainObject(body.activeProperty) && typeof body.activeProperty.id === "string" && typeof body.activeProperty.title === "string" ? {
    id: sanitizeString(body.activeProperty.id, 128),
    title: sanitizeString(body.activeProperty.title, 200)
  } : void 0;
  const fallbackIntent = parseOperationalIntent(message, activeProperty);
  const provider = getNvidiaProviderInfo();
  if (provider.configured) {
    const chiefDef = getAgentDefinition(CHIEF_OF_STAFF_ID);
    const aiRes = await callNvidiaAgentModel({
      systemInstruction: [
        BASE_GUARDRAILS,
        chiefDef ? buildAgentSystemInstruction(chiefDef) : "",
        "Interprete a solicita\xE7\xE3o do usu\xE1rio em portugu\xEAs e identifique se ela corresponde a uma opera\xE7\xE3o de neg\xF3cio nos dom\xEDnios: organization, clients, properties, jobs, documents, tracking.",
        'NUNCA invente dados (CPF, CNPJ, endere\xE7o, \xE1rea, telefone, matr\xEDcula). Se a a\xE7\xE3o for apenas conversa/pergunta conceitual, retorne "intent": null.',
        "A\xE7\xF5es suportadas: get, search, list, list_members, create, update, delete, close_or_emit, update_meta, identify_missing, replace_official, summary, pendings, next_steps.",
        'Responda EXCLUSIVAMENTE em JSON: { "reply": "resposta breve", "routedAgentId": "chief_of_staff|onboarding_guide|documentation_lead|valuation_engineering_lead|inspection_lead", "intent": null | { "domain": "...", "action": "...", "targetQuery": "opcional", "payload": {}, "summary": "resumo curto" } }.'
      ].join("\n"),
      userPrompt: JSON.stringify({
        mensagem: message,
        imovelAtivo: activeProperty ?? null
      }),
      expectJson: true,
      timeoutMs: 14e3
    });
    if (aiRes.status === "success" && aiRes.parsedJson) {
      let validatedIntent = fallbackIntent;
      const rawIntent = aiRes.parsedJson.intent;
      if (isPlainObject(rawIntent)) {
        const d = sanitizeString(rawIntent.domain, 40);
        const a = sanitizeString(rawIntent.action, 40);
        if (VALID_OPERATION_DOMAINS.has(d) && VALID_OPERATION_ACTIONS.has(a)) {
          validatedIntent = {
            domain: d,
            action: a,
            targetQuery: sanitizeString(rawIntent.targetQuery, 160) || void 0,
            payload: isPlainObject(rawIntent.payload) ? rawIntent.payload : void 0,
            routedAgentId: sanitizeString(aiRes.parsedJson.routedAgentId, 60) || fallbackIntent?.routedAgentId || CHIEF_OF_STAFF_ID,
            summary: sanitizeString(rawIntent.summary, 200) || fallbackIntent?.summary || `${d}.${a}`
          };
        }
      } else if (rawIntent === null && !fallbackIntent) {
        validatedIntent = null;
      }
      return {
        status: 200,
        payload: {
          reply: sanitizeString(aiRes.parsedJson.reply, 2e3) || fallbackIntent?.summary || "Entendi sua solicita\xE7\xE3o.",
          routedAgentId: validatedIntent?.routedAgentId || sanitizeString(aiRes.parsedJson.routedAgentId, 60) || CHIEF_OF_STAFF_ID,
          intent: validatedIntent,
          modelVersion: aiRes.model || provider.primaryModel,
          providerConfigured: true
        }
      };
    }
    return {
      status: 200,
      payload: {
        reply: fallbackIntent ? `Identifiquei a solicita\xE7\xE3o: ${fallbackIntent.summary}` : "N\xE3o foi poss\xEDvel consultar o modelo de IA neste momento. Voc\xEA pode reformular ou usar os comandos diretos de cadastro e consulta.",
        routedAgentId: fallbackIntent?.routedAgentId ?? CHIEF_OF_STAFF_ID,
        intent: fallbackIntent,
        modelVersion: "deterministic-intent-parser-v1",
        providerConfigured: true,
        providerWarning: aiRes.error
      }
    };
  }
  return {
    status: 200,
    payload: {
      reply: fallbackIntent ? `Identifiquei a solicita\xE7\xE3o: ${fallbackIntent.summary}` : "Posso executar consultas e atualiza\xE7\xF5es diretas (ex.: cadastrar cliente, alterar \xE1rea constru\xEDda do im\xF3vel, listar pend\xEAncias ou documentos faltantes).",
      routedAgentId: fallbackIntent?.routedAgentId ?? CHIEF_OF_STAFF_ID,
      intent: fallbackIntent,
      modelVersion: "deterministic-intent-parser-v1",
      providerConfigured: false
    }
  };
}

// src/server/agentDocumentHandlers.ts
init_supabaseAdmin();
function requireAdmin3(authCtx) {
  if (!authCtx) {
    return { ok: false, status: 401, error: "Contexto de autenticacao ausente." };
  }
  if (authCtx.role !== "owner" && authCtx.role !== "admin") {
    return {
      ok: false,
      status: 403,
      error: "Somente administradores da organizacao podem editar documentos operacionais dos agentes."
    };
  }
  return { ok: true };
}
function getOrgId(req, res) {
  const authCtx = res.locals.aiAuth;
  if (authCtx?.orgId) return authCtx.orgId;
  const body = req.body && typeof req.body === "object" ? req.body : {};
  if (typeof body.orgId === "string") return body.orgId;
  const header = req.headers["x-org-id"];
  if (typeof header === "string") return header;
  const query = req.query && typeof req.query === "object" ? req.query : {};
  if (typeof query.orgId === "string") return query.orgId;
  return void 0;
}
async function handleListAgentDocuments(req, res) {
  try {
    const orgId = getOrgId(req, res);
    if (!orgId) {
      res.status(400).json({ error: "Organizacao invalida ou nao informada." });
      return;
    }
    const scope = req.query.scope;
    const agentId = typeof req.query.agentId === "string" ? req.query.agentId : void 0;
    const limit = req.query.limit ? Number(req.query.limit) : void 0;
    const docs = await listAgentDocuments(orgId, {
      scope: scope === "individual" || scope === "shared" || scope === "legacy" ? scope : void 0,
      agentId,
      limit
    });
    res.json({ organizationId: orgId, count: docs.length, documents: docs });
  } catch (error) {
    if (error.name === "AdminSupabaseUnavailable") {
      res.status(503).json({ error: "Cadastro operacional indispon\xEDvel neste ambiente." });
      return;
    }
    console.error("Erro ao listar documentos de agente:", error);
    res.status(500).json({ error: "Falha ao listar documentos de agente." });
  }
}
async function handleGetAgentDocument(req, res) {
  try {
    const orgId = getOrgId(req, res);
    if (!orgId) {
      res.status(400).json({ error: "Organizacao invalida ou nao informada." });
      return;
    }
    const { documentId } = req.params;
    if (!documentId || typeof documentId !== "string") {
      res.status(400).json({ error: "documentId e obrigatorio." });
      return;
    }
    const doc = await getAgentDocument(orgId, documentId);
    if (!doc) {
      res.status(404).json({ error: "Documento nao encontrado." });
      return;
    }
    res.json({ organizationId: orgId, document: doc });
  } catch (error) {
    if (error.name === "AdminSupabaseUnavailable") {
      res.status(503).json({ error: "Cadastro operacional indispon\xEDvel neste ambiente." });
      return;
    }
    console.error("Erro ao obter documento de agente:", error);
    res.status(500).json({ error: "Falha ao obter documento de agente." });
  }
}
async function handleListDocumentVersions(req, res) {
  try {
    const orgId = getOrgId(req, res);
    if (!orgId) {
      res.status(400).json({ error: "Organizacao invalida ou nao informada." });
      return;
    }
    const { documentId } = req.params;
    const versions = await listDocumentVersions(orgId, documentId);
    res.json({ organizationId: orgId, documentId, count: versions.length, versions });
  } catch (error) {
    if (error.name === "AdminSupabaseUnavailable") {
      res.status(503).json({ error: "Cadastro operacional indispon\xEDvel neste ambiente." });
      return;
    }
    console.error("Erro ao listar versoes do documento:", error);
    res.status(500).json({ error: "Falha ao listar versoes do documento." });
  }
}
async function handleSaveDocumentVersion(req, res) {
  try {
    const authCtx = res.locals.aiAuth;
    const adminCheck = requireAdmin3(authCtx);
    if (!adminCheck.ok) {
      res.status(adminCheck.status).json({ error: adminCheck.error });
      return;
    }
    const orgId = authCtx.orgId;
    const updatedBy = authCtx.uid;
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const documentId = typeof body.documentId === "string" ? body.documentId : void 0;
    const content = typeof body.content === "string" ? body.content : void 0;
    const changeNote = typeof body.changeNote === "string" ? body.changeNote.slice(0, 300) : void 0;
    if (!documentId || !content) {
      res.status(400).json({ error: "documentId e conteudo sao obrigatorios." });
      return;
    }
    if (content.length > 2e5) {
      res.status(413).json({ error: "Conteudo excede o limite permitido." });
      return;
    }
    const input = { documentId, content, updatedBy, changeNote };
    const result = await createDocumentVersion(orgId, input, updatedBy);
    const document2 = {
      documentId: result.document.documentId,
      organizationId: orgId,
      agentId: result.document.agentId,
      scope: result.document.scope,
      fileName: result.document.fileName,
      content: result.document.content,
      originalPath: result.document.originalPath,
      version: result.document.version,
      sha256: result.document.sha256,
      isLegacy: result.document.isLegacy,
      updatedAt: result.document.updatedAt,
      updatedBy: result.document.updatedBy,
      changeNote: result.document.changeNote,
      migratedAt: result.document.migratedAt
    };
    res.status(200).json({
      ok: true,
      organizationId: orgId,
      document: document2,
      version: {
        versionId: result.version.versionId,
        version: result.version.version,
        sha256: result.version.sha256,
        updatedBy: result.version.updatedBy,
        changeNote: result.version.changeNote
      }
    });
  } catch (error) {
    if (error.name === "AdminSupabaseUnavailable") {
      res.status(503).json({ error: "Cadastro operacional indispon\xEDvel neste ambiente." });
      return;
    }
    console.error("Erro ao salvar versao do documento:", error);
    res.status(500).json({ error: "Falha ao salvar versao do documento." });
  }
}
async function handleRestoreDocumentVersion(req, res) {
  try {
    const authCtx = res.locals.aiAuth;
    const adminCheck = requireAdmin3(authCtx);
    if (!adminCheck.ok) {
      res.status(adminCheck.status).json({ error: adminCheck.error });
      return;
    }
    const orgId = authCtx.orgId;
    const updatedBy = authCtx.uid;
    const { documentId } = req.params;
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const versionRaw = body.version;
    const version = typeof versionRaw === "number" ? versionRaw : typeof versionRaw === "string" ? Number(versionRaw) : Number(String(versionRaw ?? ""));
    if (!documentId || typeof documentId !== "string") {
      res.status(400).json({ error: "documentId e obrigatorio." });
      return;
    }
    if (!Number.isFinite(version) || version < 1) {
      res.status(400).json({ error: "versao invalida." });
      return;
    }
    const restored = await restoreDocumentVersion(orgId, documentId, version, updatedBy);
    res.json({
      ok: true,
      organizationId: orgId,
      document: {
        documentId: restored.documentId,
        version: restored.version,
        sha256: restored.sha256,
        updatedBy: restored.updatedBy,
        updatedAt: restored.updatedAt,
        changeNote: restored.changeNote
      }
    });
  } catch (error) {
    if (error.name === "AdminSupabaseUnavailable") {
      res.status(503).json({ error: "Cadastro operacional indispon\xEDvel neste ambiente." });
      return;
    }
    if (error.message?.includes("nao encontrado")) {
      res.status(404).json({ error: error.message });
      return;
    }
    console.error("Erro ao restaurar versao do documento:", error);
    res.status(500).json({ error: "Falha ao restaurar versao do documento." });
  }
}
async function handleDocumentAdminStatus(_req, res) {
  const summary = getSupabasePublicConfigSummary();
  res.json({
    adminSupabaseAvailable: isAdminSupabaseAvailable(),
    configured: summary.configured,
    ...summary.host ? { host: summary.host } : {}
  });
}

// server.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var PORT = 3e3;
var isProduction = process.env.NODE_ENV === "production";
var READ_ROLES = [
  "owner",
  "admin",
  "gestor",
  "revisor",
  "profissional",
  "avaliador",
  "perito"
];
var MARKET_ROLES = ["owner", "admin", "gestor", "revisor"];
var ADMIN_ROLES = ["owner", "admin"];
var AUTO_SEARCH_RUNS = /* @__PURE__ */ new Map();
function makeMethodNotAllowed(allow) {
  return (_req, res) => {
    res.setHeader("Allow", allow);
    res.status(405).json({
      code: "METHOD_NOT_ALLOWED",
      error: `M\xE9todo n\xE3o permitido. Utilize: ${allow}.`
    });
  };
}
function isPlainObject2(value) {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}
function getAuthContext(res) {
  return res.locals.aiAuth;
}
async function createApp(options = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "2mb" }));
  app.use((err, req, res, next) => {
    if (err instanceof SyntaxError && "body" in err && req.path.startsWith("/api/")) {
      res.status(400).json({
        code: "INVALID_JSON",
        error: "Corpo da requisi\xE7\xE3o JSON inv\xE1lido ou malformado."
      });
      return;
    }
    next(err);
  });
  const limiter = createSlidingWindowRateLimiter({ maxRequests: 60, windowMs: 6e4 });
  const aiRouterConfig = options.aiRouterConfig ?? getAiRouterConfig();
  const demoCollector = options.demoPropertyCollector ?? collectPublicDemoPropertyListings;
  const makeAuth = (allowedRoles) => createAiAuthMiddleware({
    allowedRoles,
    limiter,
    verifyToken: options.verifyToken,
    lookupMember: options.lookupMember
  });
  const userOnlyAuth = createSupabaseUserAuthMiddleware({
    limiter,
    verifyToken: options.verifyToken
  });
  app.get("/api/health", (_req, res) => {
    const supabase = getSupabaseServerConfigSummary();
    res.json({
      status: "ok",
      service: "basetecnica",
      supabaseConfigured: supabase.configured,
      supabaseAdminConfigured: supabase.adminConfigured,
      aiProvidersConfigured: listAiProviderStatuses(aiRouterConfig).some((p) => p.configured)
    });
  });
  app.get("/api/config", (_req, res) => {
    const publicConfig = getSupabasePublicRuntimeConfig();
    res.setHeader("Cache-Control", "no-store");
    res.json({
      configured: isSupabaseServerConfigured(),
      adminConfigured: isSupabaseAdminConfigured(),
      supabase: publicConfig ? { url: publicConfig.url, anonKey: publicConfig.anonKey } : null
    });
  });
  const providersHandler = (_req, res) => {
    const providers = listAiProviderStatuses(aiRouterConfig);
    const geminiEntry = providers.find((p) => p.providerId === "gemini_secondary");
    res.json({
      providers,
      geminiFallbackEnabled: Boolean(
        geminiEntry?.configured && aiRouterConfig.geminiApiKey && aiRouterConfig.nvidiaApiKey === void 0
      )
    });
  };
  app.get("/api/ai/providers", makeAuth(READ_ROLES), providersHandler);
  app.post("/api/ai/providers", makeAuth(READ_ROLES), providersHandler);
  app.post("/api/ai/assist", makeAuth(MARKET_ROLES), async (req, res) => {
    const body = isPlainObject2(req.body) ? req.body : {};
    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    if (!prompt) {
      res.status(400).json({ error: "Informe um prompt v\xE1lido para assist\xEAncia t\xE9cnica." });
      return;
    }
    const task = typeof body.task === "string" ? body.task : "revisar_texto";
    const context = isPlainObject2(body.context) ? body.context : {};
    const result = await runAiModelRouter(
      {
        task,
        systemInstruction: "Voc\xEA \xE9 um assistente t\xE9cnico de engenharia de avalia\xE7\xF5es (ABNT NBR 14653). Responda de forma objetiva, audit\xE1vel e baseada apenas nos dados fornecidos.",
        userPrompt: `${prompt}

Contexto:
${JSON.stringify(context)}`,
        evidenceCount: Math.max(1, Object.keys(context).length),
        requireEvidence: false
      },
      { config: aiRouterConfig, executor: options.aiExecutor }
    );
    if (result.status !== "success") {
      res.status(502).json({
        error: result.errorMessage || "Nenhum provedor de IA dispon\xEDvel para responder.",
        execution: {
          task,
          status: result.status,
          selectedProviderId: result.selectedProviderId,
          attempts: result.attempts
        }
      });
      return;
    }
    res.json({
      text: result.text || "",
      execution: {
        task,
        status: result.status,
        selectedProviderId: result.selectedProviderId,
        selectedModel: result.selectedModel,
        usedFallback: result.usedFallback,
        evidenceCount: Math.max(1, Object.keys(context).length)
      }
    });
  });
  app.all("/api/ai/assist", makeMethodNotAllowed("POST"));
  app.post("/api/ai/analyze-template", makeAuth(ADMIN_ROLES), async (req, res) => {
    const body = isPlainObject2(req.body) ? req.body : {};
    const rawText = typeof body.rawText === "string" ? body.rawText.trim() : "";
    if (rawText.length < 15) {
      res.status(400).json({ error: "Envie um texto de modelo com pelo menos 15 caracteres." });
      return;
    }
    const result = await runAiModelRouter(
      {
        task: "estruturar_modelo",
        systemInstruction: "Extraia a estrutura de se\xE7\xF5es do modelo de laudo em JSON com chaves suggestedName, sections (array de {number, title, content, required}) e notes.",
        userPrompt: rawText,
        expectJson: true,
        evidenceCount: 1,
        requireEvidence: false
      },
      { config: aiRouterConfig, executor: options.aiExecutor }
    );
    if (result.status !== "success") {
      res.status(502).json({ error: result.errorMessage || "Falha ao analisar modelo." });
      return;
    }
    let proposal = result.parsedJson;
    if (!proposal && result.text) {
      try {
        proposal = JSON.parse(result.text);
      } catch {
        proposal = { suggestedName: "Modelo Analisado", sections: [], notes: result.text };
      }
    }
    res.json({ proposal });
  });
  app.all("/api/ai/analyze-template", makeMethodNotAllowed("POST"));
  app.post("/api/rag/retrieve", makeAuth(READ_ROLES), async (req, res) => {
    const body = isPlainObject2(req.body) ? req.body : {};
    const query = typeof body.query === "string" ? body.query.trim() : "";
    const records = Array.isArray(body.records) ? body.records : [];
    if (!query) {
      res.status(400).json({ error: "Informe uma consulta v\xE1lida para recupera\xE7\xE3o de evid\xEAncias." });
      return;
    }
    const result = await retrieveGroundedEvidence(records, {
      query,
      subjectCategory: typeof body.subjectCategory === "string" ? body.subjectCategory : void 0,
      subjectType: typeof body.subjectType === "string" ? body.subjectType : void 0,
      subjectCity: typeof body.subjectCity === "string" ? body.subjectCity : void 0,
      excludeDemo: body.excludeDemo === true,
      topK: typeof body.topK === "number" ? body.topK : 10
    });
    res.json(result);
  });
  app.all("/api/rag/retrieve", makeMethodNotAllowed("POST"));
  const marketProvidersHandler = (req, res) => {
    const city = typeof req.query.city === "string" ? req.query.city : typeof req.body?.city === "string" ? req.body.city : void 0;
    const state = typeof req.query.state === "string" ? req.query.state : typeof req.body?.state === "string" ? req.body.state : void 0;
    res.json({ providers: listNationalMarketProviderStatuses(city, state) });
  };
  app.get("/api/market/providers", makeAuth(MARKET_ROLES), marketProvidersHandler);
  app.post("/api/market/providers", makeAuth(MARKET_ROLES), marketProvidersHandler);
  app.post("/api/market/search", makeAuth(MARKET_ROLES), async (req, res) => {
    const body = isPlainObject2(req.body) ? req.body : {};
    if (!isPlainObject2(body.criteria)) {
      res.status(400).json({ error: "Informe os crit\xE9rios de pesquisa (criteria)." });
      return;
    }
    const result = await executeNationalMarketSearch(body.criteria);
    res.json(result);
  });
  app.post("/api/market/auto-search", makeAuth(MARKET_ROLES), async (req, res) => {
    const auth = getAuthContext(res);
    const body = isPlainObject2(req.body) ? req.body : {};
    if (!isPlainObject2(body.criteria)) {
      res.status(400).json({ error: "Informe os crit\xE9rios para pesquisa autom\xE1tica." });
      return;
    }
    const runId = `prun_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const entry = {
      runId,
      orgId: auth?.orgId ?? "",
      status: "em_execucao",
      createdAt: Date.now()
    };
    AUTO_SEARCH_RUNS.set(runId, entry);
    void executeNationalMarketSearch(body.criteria).then((result) => {
      AUTO_SEARCH_RUNS.set(runId, { ...entry, status: result.lifecycleStatus, result });
    }).catch((err) => {
      AUTO_SEARCH_RUNS.set(runId, {
        ...entry,
        status: "falha_temporaria",
        error: err instanceof Error ? err.message : "Falha na coleta autom\xE1tica."
      });
    });
    res.status(202).json({ runId, status: "em_execucao" });
  });
  app.post(
    "/api/market/auto-search/status",
    makeAuth(MARKET_ROLES),
    (req, res) => {
      const auth = getAuthContext(res);
      const body = isPlainObject2(req.body) ? req.body : {};
      const runId = typeof body.runId === "string" ? body.runId.trim() : "";
      if (!runId) {
        res.status(400).json({ error: "Informe runId para consultar o andamento." });
        return;
      }
      const entry = AUTO_SEARCH_RUNS.get(runId);
      if (!entry || auth && entry.orgId && entry.orgId !== auth.orgId) {
        res.status(404).json({
          code: "AUTO_SEARCH_RUN_NOT_FOUND",
          status: "falha_temporaria",
          runId,
          error: "Execu\xE7\xE3o de pesquisa n\xE3o encontrada ou expirada."
        });
        return;
      }
      res.json(entry);
    }
  );
  app.post(
    "/api/demo/random-property",
    makeAuth(ADMIN_ROLES),
    async (req, res) => {
      const body = isPlainObject2(req.body) ? req.body : {};
      const criteria = isPlainObject2(body.criteria) ? body.criteria : { city: "S\xE3o Paulo", state: "SP", propertyType: "Apartamento" };
      try {
        const listings = await demoCollector(criteria);
        if (!Array.isArray(listings) || listings.length === 0) {
          res.status(404).json({
            code: "DEMO_PROPERTY_NOT_FOUND",
            error: "Nenhum an\xFAncio p\xFAblico compat\xEDvel foi localizado. Nenhum dado fict\xEDcio foi usado como substituto."
          });
          return;
        }
        const selected = listings[Math.floor(Math.random() * listings.length)];
        res.json({
          isDemo: true,
          demoPurpose: "afericao_da_plataforma",
          property: {
            title: selected.title,
            area: selected.area,
            totalPrice: selected.totalPrice,
            city: selected.city,
            state: selected.state,
            address: selected.address,
            neighborhood: selected.neighborhood,
            zipCode: selected.zipCode,
            propertyType: selected.propertyType,
            propertyCategory: selected.propertyCategory,
            bedrooms: selected.bedrooms,
            bathrooms: selected.bathrooms
          },
          source: {
            name: selected.sourceName,
            url: selected.listingUrl,
            dataNature: selected.dataNature,
            transactionType: selected.transactionType
          },
          selection: {
            strategy: "random",
            candidateCount: listings.length
          }
        });
      } catch (err) {
        res.status(502).json({
          error: err instanceof Error ? err.message : "Falha ao consultar an\xFAncios p\xFAblicos."
        });
      }
    }
  );
  app.post("/api/geocode/lookup", makeAuth(MARKET_ROLES), async (req, res) => {
    const body = isPlainObject2(req.body) ? req.body : {};
    try {
      const result = await lookupAndGeocodeBrazilianAddress({
        zipCode: typeof body.zipCode === "string" ? body.zipCode : typeof body.cep === "string" ? body.cep : void 0,
        street: typeof body.street === "string" ? body.street : typeof body.address === "string" ? body.address : void 0,
        streetNumber: typeof body.streetNumber === "string" ? body.streetNumber : void 0,
        neighborhood: typeof body.neighborhood === "string" ? body.neighborhood : void 0,
        city: typeof body.city === "string" ? body.city : void 0,
        state: typeof body.state === "string" ? body.state : void 0
      });
      res.json(result);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : "Falha na geocodifica\xE7\xE3o."
      });
    }
  });
  app.get("/api/agents/catalog", makeAuth(READ_ROLES), async (_req, res) => {
    const auth = getAuthContext(res);
    const catalog = await handleAgentsCatalog(auth?.orgId ?? "");
    res.json({
      ...catalog,
      provider: {
        ...catalog.provider,
        geminiFallbackEnabled: false
      }
    });
  });
  app.post("/api/agents/plan", makeAuth(MARKET_ROLES), async (req, res) => {
    const body = isPlainObject2(req.body) ? req.body : {};
    const out = await handleAgentsPlan(body);
    res.status(out.status).json(out.payload);
  });
  app.post(
    "/api/agents/execute-task",
    makeAuth(MARKET_ROLES),
    async (req, res) => {
      const auth = getAuthContext(res);
      const body = isPlainObject2(req.body) ? req.body : {};
      const out = await handleAgentsExecuteTask(body, {
        orgId: auth?.orgId ?? "",
        uid: auth?.uid ?? "",
        role: auth?.role ?? "consulta"
      });
      res.status(out.status).json(out.payload);
    }
  );
  app.post("/api/agents/chat", makeAuth(MARKET_ROLES), async (req, res) => {
    const body = isPlainObject2(req.body) ? req.body : {};
    const out = await handleAgentsChat(body);
    res.status(out.status).json(out.payload);
  });
  app.post(
    "/api/agents/operate",
    makeAuth(MARKET_ROLES),
    async (req, res) => {
      const body = isPlainObject2(req.body) ? req.body : {};
      const out = await handleOperationalChatInterpret(body);
      res.status(out.status).json(out.payload);
    }
  );
  app.post("/api/agents/onboarding-guide", userOnlyAuth, async (req, res) => {
    const body = isPlainObject2(req.body) ? req.body : {};
    const user = res.locals.supabaseUser;
    const orgId = typeof body.orgId === "string" && body.orgId.trim() ? body.orgId.trim() : void 0;
    const out = await handleOnboardingGuide(body, {
      uid: user?.uid ?? "",
      orgId,
      mode: orgId ? "org_verified" : "pre_org"
    });
    res.status(out.status).json(out.payload);
  });
  app.get("/api/agents/documents/status", makeAuth(ADMIN_ROLES), handleDocumentAdminStatus);
  app.get("/api/agents/documents", makeAuth(READ_ROLES), handleListAgentDocuments);
  app.get("/api/agents/documents/:docId", makeAuth(READ_ROLES), handleGetAgentDocument);
  app.get(
    "/api/agents/documents/:docId/versions",
    makeAuth(READ_ROLES),
    handleListDocumentVersions
  );
  app.post(
    "/api/agents/documents/:docId/versions",
    makeAuth(ADMIN_ROLES),
    handleSaveDocumentVersion
  );
  app.post(
    "/api/agents/documents/:docId/restore",
    makeAuth(ADMIN_ROLES),
    handleRestoreDocumentVersion
  );
  app.post("/api/platform/chat", userOnlyAuth, async (req, res) => {
    const body = isPlainObject2(req.body) ? req.body : {};
    const out = await handleAgentsChat({
      message: typeof body.message === "string" ? body.message : ""
    });
    res.status(out.status).json(out.payload);
  });
  app.use("/api", (_req, res) => {
    res.status(404).json({
      code: "API_ROUTE_NOT_FOUND",
      error: "Rota de API n\xE3o encontrada."
    });
  });
  if (options.attachVite) {
    if (!isProduction) {
      const { createServer: createViteServer } = await import("vite");
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: "spa"
      });
      app.use(vite.middlewares);
    } else {
      const distPath = path.resolve(__dirname, "dist");
      app.use(express.static(distPath));
      app.use((_req, res) => {
        const indexFile = path.join(distPath, "index.html");
        if (fs.existsSync(indexFile)) {
          res.sendFile(indexFile);
        } else {
          res.status(404).send("Build de produ\xE7\xE3o n\xE3o encontrado.");
        }
      });
    }
  }
  return app;
}
var isDirectEntry = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isDirectEntry) {
  createApp({ attachVite: true }).then((app) => {
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`BaseT\xE9cnica / LaudoImob rodando em http://localhost:${PORT}`);
    });
  }).catch((err) => {
    console.error("Erro fatal ao iniciar servidor:", err);
    process.exit(1);
  });
}
export {
  createApp
};
