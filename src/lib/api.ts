export interface SummaryStats {
  carbonLogsCount: number;
  avgDailyCarbonKg: number;
  activeActionsCount: number;
  totalVolunteers: number;
  totalPledges: number;
  reportsReceived: number;
}

export interface CarbonLogEntry {
  id: string;
  actorKey: string;
  actorType: 'guest' | 'sso';
  displayName: string;
  logDate: string;
  transportKg: number;
  energyKg: number;
  foodKg: number;
  wasteKg: number;
  totalKg: number;
  note: string;
  createdAt: string;
}

export interface GreenActionItem {
  id: string;
  titleId: string;
  titleEn: string;
  category: 'reforestation' | 'marine' | 'zero_waste' | 'wildlife';
  region: string;
  eventDate: string;
  organizer: string;
  targetVolunteers: number;
  currentVolunteers: number;
  descriptionId: string;
  descriptionEn: string;
  status: 'open' | 'ongoing' | 'completed';
  createdAt: string;
}

export interface EvidenceUploadResult {
  key: string;
  url: string;
  mime: string;
  size: number;
}

export interface ReportReceipt {
  referenceCode: string;
  category: string;
  urgency: string;
  locationText: string;
  evidenceCount: number;
  status: 'received' | 'reviewing' | 'escalated' | 'resolved';
  publicNote?: string;
  createdAt: string;
  updatedAt?: string;
}

const LOCAL_CARBON_KEY = 'vz_green_carbon_logs_v1';

function readLocalCarbonLogs(actorKey: string): CarbonLogEntry[] {
  try {
    const raw = localStorage.getItem(LOCAL_CARBON_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CarbonLogEntry[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => item.actorKey === actorKey);
  } catch {
    return [];
  }
}

function writeLocalCarbonLogs(entries: CarbonLogEntry[]): void {
  try {
    localStorage.setItem(LOCAL_CARBON_KEY, JSON.stringify(entries.slice(0, 400)));
  } catch {
    // Ignore quota errors
  }
}

export function getLocalGuestCarbonLogs(guestActorKey: string): CarbonLogEntry[] {
  if (!guestActorKey.startsWith('guest_')) return [];
  return readLocalCarbonLogs(guestActorKey);
}

export function clearLocalGuestCarbonLogs(guestActorKey: string): void {
  if (!guestActorKey.startsWith('guest_')) return;
  try {
    const raw = localStorage.getItem(LOCAL_CARBON_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as CarbonLogEntry[];
    if (!Array.isArray(parsed)) return;
    const remaining = parsed.filter((item) => item.actorKey !== guestActorKey);
    localStorage.setItem(LOCAL_CARBON_KEY, JSON.stringify(remaining));
  } catch {
    // Ignore storage errors
  }
}

export async function fetchSummaryStats(): Promise<SummaryStats> {
  const res = await fetch('/api/summary');
  if (!res.ok) throw new Error('Failed to load summary');
  return (await res.json()) as SummaryStats;
}

function buildAuthHeaders(accessToken?: string, json = false): Record<string, string> {
  const headers: Record<string, string> = {};
  if (json) headers['Content-Type'] = 'application/json';
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  return headers;
}

export async function fetchCarbonLogs(
  actorKey: string,
  accessToken?: string
): Promise<CarbonLogEntry[]> {
  try {
    const res = await fetch(`/api/carbon?actorKey=${encodeURIComponent(actorKey)}`, {
      headers: buildAuthHeaders(accessToken),
    });
    if (!res.ok) throw new Error('API unavailable');
    const data = (await res.json()) as { logs?: CarbonLogEntry[] };
    const serverLogs = Array.isArray(data.logs) ? data.logs : [];
    if (serverLogs.length > 0) {
      writeLocalCarbonLogs(serverLogs);
      return serverLogs;
    }
    return readLocalCarbonLogs(actorKey);
  } catch {
    return readLocalCarbonLogs(actorKey);
  }
}

export async function createCarbonLog(
  payload: {
    actorKey: string;
    actorType: 'guest' | 'sso';
    displayName: string;
    logDate: string;
    transportKg: number;
    energyKg: number;
    foodKg: number;
    wasteKg: number;
    note: string;
  },
  accessToken?: string
): Promise<CarbonLogEntry> {
  const res = await fetch('/api/carbon', {
    method: 'POST',
    headers: buildAuthHeaders(accessToken, true),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Failed to save carbon log');
  }
  const data = (await res.json()) as { log: CarbonLogEntry };
  const current = readLocalCarbonLogs(payload.actorKey);
  writeLocalCarbonLogs([data.log, ...current.filter((item) => item.id !== data.log.id)]);
  return data.log;
}

export async function deleteCarbonLog(
  id: string,
  actorKey: string,
  accessToken?: string
): Promise<void> {
  const res = await fetch(
    `/api/carbon/${encodeURIComponent(id)}?actorKey=${encodeURIComponent(actorKey)}`,
    { method: 'DELETE', headers: buildAuthHeaders(accessToken) }
  );
  if (!res.ok) {
    throw new Error('Failed to delete carbon log');
  }
  const current = readLocalCarbonLogs(actorKey);
  writeLocalCarbonLogs(current.filter((item) => item.id !== id));
}

export async function fetchConservationPledges(
  actorKey: string,
  accessToken?: string
): Promise<{ counts: Record<string, number>; myPledges: string[] }> {
  const res = await fetch(`/api/conservation/pledges?actorKey=${encodeURIComponent(actorKey)}`, {
    headers: buildAuthHeaders(accessToken),
  });
  if (!res.ok) throw new Error('Failed to load pledges');
  return (await res.json()) as { counts: Record<string, number>; myPledges: string[] };
}

export async function submitConservationPledge(
  payload: {
    speciesId: string;
    actorKey: string;
    supporterName: string;
  },
  accessToken?: string
): Promise<{ ok: boolean; alreadyPledged: boolean }> {
  const res = await fetch('/api/conservation/pledge', {
    method: 'POST',
    headers: buildAuthHeaders(accessToken, true),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('Failed to record pledge');
  return (await res.json()) as { ok: boolean; alreadyPledged: boolean };
}

export async function fetchGreenActions(
  actorKey: string,
  accessToken?: string
): Promise<{ actions: GreenActionItem[]; joinedIds: string[] }> {
  const res = await fetch(`/api/actions?actorKey=${encodeURIComponent(actorKey)}`, {
    headers: buildAuthHeaders(accessToken),
  });
  if (!res.ok) throw new Error('Failed to load community actions');
  return (await res.json()) as { actions: GreenActionItem[]; joinedIds: string[] };
}

export async function joinGreenAction(
  actionId: string,
  actorKey: string,
  participantName: string,
  accessToken?: string
): Promise<{ ok: boolean; alreadyJoined: boolean; currentVolunteers: number }> {
  const res = await fetch(`/api/actions/${encodeURIComponent(actionId)}/join`, {
    method: 'POST',
    headers: buildAuthHeaders(accessToken, true),
    body: JSON.stringify({ actorKey, participantName }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Failed to join action');
  }
  return (await res.json()) as { ok: boolean; alreadyJoined: boolean; currentVolunteers: number };
}

export async function createGreenAction(
  payload: {
    title: string;
    category: GreenActionItem['category'];
    region: string;
    eventDate: string;
    organizer: string;
    targetVolunteers: number;
    description: string;
    actorKey: string;
    turnstileToken: string;
  },
  accessToken?: string
): Promise<GreenActionItem> {
  const res = await fetch('/api/actions', {
    method: 'POST',
    headers: buildAuthHeaders(accessToken, true),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Failed to create green action');
  }
  const data = (await res.json()) as { action: GreenActionItem };
  return data.action;
}

export async function uploadEvidencePhoto(file: File): Promise<EvidenceUploadResult> {
  const res = await fetch('/api/evidence/upload', {
    method: 'POST',
    headers: {
      'Content-Type': file.type || 'application/octet-stream',
    },
    body: file,
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Failed to upload evidence photo');
  }
  return (await res.json()) as EvidenceUploadResult;
}

export async function submitEcologyReport(payload: {
  category: string;
  urgency: string;
  locationText: string;
  targetUrl: string;
  description: string;
  isAnonymous: boolean;
  reporterContact: string;
  evidenceKeys: string[];
  turnstileToken: string;
}): Promise<ReportReceipt> {
  const res = await fetch('/api/reports', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Failed to submit report');
  }
  const data = (await res.json()) as { report: ReportReceipt };
  return data.report;
}

export async function lookupReportStatus(referenceCode: string): Promise<ReportReceipt> {
  const res = await fetch(`/api/reports/${encodeURIComponent(referenceCode.trim().toUpperCase())}`);
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Report not found');
  }
  const data = (await res.json()) as { report: ReportReceipt };
  return data.report;
}

export interface ConservationArticle {
  id: string;
  title: string;
  speciesTag: string;
  category: string;
  summary: string;
  content: string;
  imageUrl: string;
  sourceUrl: string;
  authorActorKey: string;
  authorName: string;
  authorAvatar: string;
  createdAt: string;
}

export interface CommunitySpeciesItem {
  id: string;
  scientificName: string;
  commonName: string;
  status: 'CR' | 'EN' | 'VU' | 'KEY_HABITAT';
  region: string;
  population: string;
  summary: string;
  threats: string[];
  protectionSteps: string[];
  imageUrl: string;
  sourceUrl: string;
  authorActorKey: string;
  authorName: string;
  createdAt: string;
}

export interface ConservationComment {
  id: string;
  targetType: 'species' | 'article' | 'timeline';
  targetId: string;
  parentId: string | null;
  rootId: string | null;
  depth: number;
  authorActorKey: string;
  authorType: 'guest' | 'sso';
  authorName: string;
  authorAvatar: string;
  body: string;
  likesCount: number;
  likedByMe: boolean;
  createdAt: string;
}

export interface OfficialFeedItem {
  id: string;
  sourceId: string;
  sourceName: string;
  scope: 'national_gov' | 'national_conservation' | 'international';
  title: string;
  summary: string;
  url: string;
  publishedAt: string;
  category: string;
}

export interface OfficialFeedSourceStatus {
  id: string;
  name: string;
  scope: 'national_gov' | 'national_conservation' | 'international';
  portalUrl: string;
  status: 'live' | 'unavailable';
  count: number;
}

export interface OfficialFeedsPayload {
  fetchedAt: string;
  items: OfficialFeedItem[];
  sources: OfficialFeedSourceStatus[];
}

export async function fetchConservationArticles(): Promise<ConservationArticle[]> {
  const res = await fetch('/api/conservation/articles');
  if (!res.ok) return [];
  const data = (await res.json()) as { articles?: ConservationArticle[] };
  return Array.isArray(data.articles) ? data.articles : [];
}

export async function createConservationArticle(
  payload: {
    title: string;
    speciesTag: string;
    category: string;
    summary: string;
    content: string;
    imageUrl: string;
    sourceUrl: string;
    actorKey: string;
    actorType: 'guest' | 'sso';
    authorName: string;
    authorAvatar: string;
    turnstileToken: string;
  },
  accessToken?: string
): Promise<ConservationArticle> {
  const res = await fetch('/api/conservation/articles', {
    method: 'POST',
    headers: buildAuthHeaders(accessToken, true),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Failed to publish conservation article');
  }
  const data = (await res.json()) as { article: ConservationArticle };
  return data.article;
}

export async function fetchCommunitySpecies(): Promise<CommunitySpeciesItem[]> {
  const res = await fetch('/api/conservation/species');
  if (!res.ok) return [];
  const data = (await res.json()) as { species?: CommunitySpeciesItem[] };
  return Array.isArray(data.species) ? data.species : [];
}

export async function createCommunitySpecies(
  payload: {
    scientificName: string;
    commonName: string;
    status: 'CR' | 'EN' | 'VU' | 'KEY_HABITAT';
    region: string;
    population: string;
    summary: string;
    threats: string[];
    protectionSteps: string[];
    imageUrl: string;
    sourceUrl: string;
    actorKey: string;
    actorType: 'guest' | 'sso';
    authorName: string;
    turnstileToken: string;
  },
  accessToken?: string
): Promise<CommunitySpeciesItem> {
  const res = await fetch('/api/conservation/species', {
    method: 'POST',
    headers: buildAuthHeaders(accessToken, true),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Failed to publish species profile');
  }
  const data = (await res.json()) as { species: CommunitySpeciesItem };
  return data.species;
}

export async function fetchComments(
  targetType: 'species' | 'article' | 'timeline',
  targetId: string,
  actorKey: string
): Promise<ConservationComment[]> {
  const params = new URLSearchParams({ targetType, targetId, actorKey });
  const res = await fetch(`/api/conservation/comments?${params.toString()}`);
  if (!res.ok) return [];
  const data = (await res.json()) as { comments?: ConservationComment[] };
  return Array.isArray(data.comments) ? data.comments : [];
}

export async function createComment(
  payload: {
    targetType: 'species' | 'article' | 'timeline';
    targetId: string;
    parentId?: string | null;
    actorKey: string;
    actorType: 'guest' | 'sso';
    authorName: string;
    authorAvatar: string;
    body: string;
    turnstileToken?: string;
  },
  accessToken?: string
): Promise<ConservationComment> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  const res = await fetch('/api/conservation/comments', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Failed to post comment');
  }
  const data = (await res.json()) as { comment: ConservationComment };
  return data.comment;
}

export async function toggleCommentLike(
  commentId: string,
  actorKey: string
): Promise<{ liked: boolean; likesCount: number }> {
  const res = await fetch(`/api/conservation/comments/${encodeURIComponent(commentId)}/like`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ actorKey }),
  });
  if (!res.ok) {
    throw new Error('Failed to update like');
  }
  return (await res.json()) as { liked: boolean; likesCount: number };
}

export async function deleteComment(
  commentId: string,
  actorKey: string,
  accessToken?: string
): Promise<void> {
  const res = await fetch(
    `/api/conservation/comments/${encodeURIComponent(commentId)}?actorKey=${encodeURIComponent(actorKey)}`,
    { method: 'DELETE', headers: buildAuthHeaders(accessToken) }
  );
  if (!res.ok) {
    throw new Error('Failed to delete comment');
  }
}

export async function fetchOfficialFeeds(forceRefresh = false): Promise<OfficialFeedsPayload> {
  const url = forceRefresh ? '/api/feeds?refresh=1' : '/api/feeds';
  const res = await fetch(url);
  if (!res.ok) throw new Error('Failed to load official conservation feeds');
  return (await res.json()) as OfficialFeedsPayload;
}

export async function fetchPublicReports(): Promise<ReportReceipt[]> {
  const res = await fetch('/api/reports/public');
  if (!res.ok) return [];
  const data = (await res.json()) as { reports?: ReportReceipt[] };
  return Array.isArray(data.reports) ? data.reports : [];
}

export interface RegionOption {
  code: string;
  name: string;
}

export interface ResolvedMonitorLocation {
  lat: number;
  lon: number;
  country: string;
  countryCode: string;
  province: string;
  regency: string;
  district: string;
  village: string;
  displayLabel: string;
}

export interface RealTimeCarbonMonitorData {
  fetchedAt: string;
  location: ResolvedMonitorLocation;
  airQuality: {
    co2Ppm: number | null;
    coUgM3: number | null;
    pm25: number | null;
    pm10: number | null;
    no2: number | null;
    ozone: number | null;
    usAqi: number | null;
    europeanAqi: number | null;
    aqiCategory:
      | 'good'
      | 'moderate'
      | 'unhealthy_sensitive'
      | 'unhealthy'
      | 'very_unhealthy'
      | 'hazardous';
  };
  weather: {
    temperatureC: number | null;
    humidityPct: number | null;
    windSpeedKmh: number | null;
    weatherCode: number | null;
  };
  gridIntensity: {
    gridName: string;
    gco2PerKwh: number;
    kgCo2PerKwh: number;
    sourceNote: string;
  };
  hourly24h: {
    time: string;
    co2Ppm: number | null;
    pm25: number | null;
    usAqi: number | null;
  }[];
  sources: string[];
}

export async function fetchIndonesiaRegions(
  level: 'provinces' | 'regencies' | 'districts' | 'villages',
  parentCode?: string
): Promise<RegionOption[]> {
  const params = new URLSearchParams({ level });
  if (parentCode) params.set('parent', parentCode);
  const res = await fetch(`/api/carbon/regions?${params.toString()}`);
  if (!res.ok) return [];
  const data = (await res.json()) as { regions?: RegionOption[] };
  return Array.isArray(data.regions) ? data.regions : [];
}

export async function fetchCarbonMonitor(params: {
  lat?: number;
  lon?: number;
  country?: string;
  countryCode?: string;
  province?: string;
  regency?: string;
  district?: string;
  village?: string;
  refresh?: boolean;
}): Promise<RealTimeCarbonMonitorData> {
  const qs = new URLSearchParams();
  if (typeof params.lat === 'number' && typeof params.lon === 'number') {
    qs.set('lat', String(params.lat));
    qs.set('lon', String(params.lon));
  } else {
    if (params.country) qs.set('country', params.country);
    if (params.countryCode) qs.set('countryCode', params.countryCode);
    if (params.province) qs.set('province', params.province);
    if (params.regency) qs.set('regency', params.regency);
    if (params.district) qs.set('district', params.district);
    if (params.village) qs.set('village', params.village);
  }
  if (params.refresh) qs.set('refresh', '1');

  const res = await fetch(`/api/carbon/monitor?${qs.toString()}`);
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Failed to load real-time carbon monitor');
  }
  return (await res.json()) as RealTimeCarbonMonitorData;
}

// --- Admin / Team Moderation API ---

export interface AdminMeResponse {
  ok: boolean;
  admin?: { email: string; name: string };
  webhookConfigured?: boolean;
  localPreviewMode?: boolean;
  localDevAvailable?: boolean;
  error?: string;
  email?: string;
  configured?: boolean;
}

export interface AdminReportRecord {
  id: string;
  referenceCode: string;
  category: string;
  urgency: string;
  locationText: string;
  targetUrl: string;
  description: string;
  reporterContact: string;
  isAnonymous: boolean;
  evidenceKeys: string[];
  status: 'received' | 'reviewing' | 'escalated' | 'resolved';
  publicNote: string;
  isPublicDigest: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminReportCounts {
  all: number;
  received: number;
  reviewing: number;
  escalated: number;
  resolved: number;
}

export interface AdminContentPayload {
  articles: {
    id: string;
    title: string;
    speciesTag: string;
    category: string;
    authorName: string;
    createdAt: string;
  }[];
  species: {
    id: string;
    commonName: string;
    scientificName: string;
    status: string;
    region: string;
    authorName: string;
    createdAt: string;
  }[];
  comments: {
    id: string;
    targetType: string;
    targetId: string;
    authorType: string;
    authorName: string;
    body: string;
    likesCount: number;
    createdAt: string;
  }[];
  communityPosts?: {
    id: string;
    authorType: string;
    authorName: string;
    category: string;
    locationLabel: string;
    body: string;
    createdAt: string;
  }[];
  chatMessages?: {
    id: string;
    roomId: string;
    authorType: string;
    authorName: string;
    body: string;
    createdAt: string;
  }[];
  mapPins?: {
    id: string;
    title: string;
    category: string;
    province: string;
    authorType: string;
    authorName: string;
    createdAt: string;
  }[];
}

function buildAdminHeaders(token: string, devPreview = false): Record<string, string> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (devPreview) headers['X-Dev-Admin-Preview'] = '1';
  return headers;
}

export async function fetchAdminMe(token: string, devPreview = false): Promise<AdminMeResponse> {
  const res = await fetch('/api/admin/me', {
    headers: buildAdminHeaders(token, devPreview),
  });
  const data = (await res.json().catch(() => ({ ok: false }))) as AdminMeResponse;
  return { ...data, ok: res.ok && Boolean(data.ok) };
}

export async function fetchAdminReports(
  token: string,
  status = '',
  devPreview = false
): Promise<{ reports: AdminReportRecord[]; counts: AdminReportCounts }> {
  const qs = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
  const res = await fetch(`/api/admin/reports${qs}`, {
    headers: buildAdminHeaders(token, devPreview),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Failed to load reports');
  }
  return (await res.json()) as { reports: AdminReportRecord[]; counts: AdminReportCounts };
}

export async function updateAdminReport(
  token: string,
  reportId: string,
  payload: {
    status: AdminReportRecord['status'];
    publicNote: string;
    isPublicDigest: boolean;
    notifyWebhook?: boolean;
  },
  devPreview = false
): Promise<{
  ok: boolean;
  id: string;
  status: AdminReportRecord['status'];
  publicNote: string;
  isPublicDigest: boolean;
  updatedAt: string;
}> {
  const res = await fetch(`/api/admin/reports/${encodeURIComponent(reportId)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...buildAdminHeaders(token, devPreview),
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Failed to update report');
  }
  return (await res.json()) as {
    ok: boolean;
    id: string;
    status: AdminReportRecord['status'];
    publicNote: string;
    isPublicDigest: boolean;
    updatedAt: string;
  };
}

export async function deleteAdminReport(
  token: string,
  reportId: string,
  devPreview = false
): Promise<void> {
  const res = await fetch(`/api/admin/reports/${encodeURIComponent(reportId)}`, {
    method: 'DELETE',
    headers: buildAdminHeaders(token, devPreview),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Failed to delete report');
  }
}

export async function fetchAdminContent(
  token: string,
  devPreview = false
): Promise<AdminContentPayload> {
  const res = await fetch('/api/admin/content', {
    headers: buildAdminHeaders(token, devPreview),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Failed to load community content');
  }
  return (await res.json()) as AdminContentPayload;
}

export async function deleteAdminContent(
  token: string,
  type: 'article' | 'species' | 'comment' | 'community_post' | 'chat_message' | 'map_pin',
  id: string,
  devPreview = false
): Promise<void> {
  const res = await fetch(
    `/api/admin/content/${encodeURIComponent(type)}/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      headers: buildAdminHeaders(token, devPreview),
    }
  );
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Failed to delete content');
  }
}

export async function testAdminWebhook(
  token: string,
  devPreview = false
): Promise<{ sent: boolean; status?: number; error?: string }> {
  const res = await fetch('/api/admin/webhook/test', {
    method: 'POST',
    headers: buildAdminHeaders(token, devPreview),
  });
  const data = (await res.json().catch(() => ({ sent: false }))) as {
    sent?: boolean;
    status?: number;
    error?: string;
  };
  return {
    sent: Boolean(res.ok && data.sent),
    status: data.status,
    error: data.error,
  };
}

// --- Portal Komunitas VZ Green API ---

export interface CommunityBioLink {
  label: string;
  url: string;
}

export type PassportVisibility = 'private' | 'unlisted' | 'public';

export interface CommunityProfileRecord {
  handle: string;
  passportCode: string;
  actorType: 'guest' | 'sso';
  displayName: string;
  avatarUrl: string;
  roleBadge: string;
  region: string;
  bio: string;
  links: CommunityBioLink[];
  ecoPoints: number;
  visibility?: PassportVisibility;
  shareToken?: string;
  createdAt: string;
  updatedAt: string;
  isMe?: boolean;
}

export interface CommunityPostRecord {
  id: string;
  authorActorKey: string;
  authorType: 'guest' | 'sso';
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  category: 'field_moment' | 'wildlife' | 'zero_waste' | 'restoration' | 'low_carbon';
  locationLabel: string;
  body: string;
  imageUrl: string;
  likesCount: number;
  commentsCount: number;
  likedByMe: boolean;
  createdAt: string;
}

export interface CommunityChatMessage {
  id: string;
  roomId: 'umum-hijau' | 'konservasi-satwa' | 'aksi-lapangan' | 'rendah-karbon';
  authorActorKey: string;
  authorType: 'guest' | 'sso';
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  body: string;
  replyToId: string | null;
  replyPreview: string;
  createdAt: string;
}

export interface CommunityMapPin {
  id: string;
  title: string;
  category: 'reforestation' | 'marine' | 'wildlife' | 'zero_waste' | 'education';
  province: string;
  lat: number;
  lng: number;
  summary: string;
  authorActorKey: string;
  authorType: 'guest' | 'sso';
  authorName: string;
  authorHandle: string;
  createdAt: string;
}

export interface CommunityLeaderboardEntry {
  rank: number;
  handle: string;
  passportCode: string;
  actorType: 'guest' | 'sso';
  displayName: string;
  roleBadge: string;
  region: string;
  ecoPoints: number;
}

export interface CommunityChallengeClaimRecord {
  id: string;
  challengeId: string;
  actorType: 'guest' | 'sso';
  authorName: string;
  authorHandle: string;
  note: string;
  points: number;
  createdAt: string;
}

export interface CommunityOverviewPayload {
  stats: {
    profilesCount: number;
    postsCount: number;
    pinsCount: number;
    chatCount: number;
    claimsThisWeek: number;
  };
  weekKey: string;
  recentPosts: {
    id: string;
    authorType: 'guest' | 'sso';
    authorName: string;
    authorHandle: string;
    category: string;
    locationLabel: string;
    body: string;
    imageUrl: string;
    likesCount: number;
    createdAt: string;
  }[];
  topMembers: {
    handle: string;
    passportCode: string;
    actorType: 'guest' | 'sso';
    displayName: string;
    roleBadge: string;
    region: string;
    ecoPoints: number;
  }[];
}

function buildCommunityWriteHeaders(accessToken?: string): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  return headers;
}

export async function fetchCommunityOverview(): Promise<CommunityOverviewPayload> {
  const res = await fetch('/api/community/overview');
  if (!res.ok) throw new Error('Failed to load community overview');
  return (await res.json()) as CommunityOverviewPayload;
}

export async function fetchCommunityPosts(
  actorKey: string,
  category = ''
): Promise<CommunityPostRecord[]> {
  const qs = new URLSearchParams({ actorKey });
  if (category && category !== 'all') qs.set('category', category);
  const res = await fetch(`/api/community/posts?${qs.toString()}`);
  if (!res.ok) return [];
  const data = (await res.json()) as { posts?: CommunityPostRecord[] };
  return Array.isArray(data.posts) ? data.posts : [];
}

export async function createCommunityPost(
  payload: {
    actorKey: string;
    authorName: string;
    authorHandle?: string;
    category: CommunityPostRecord['category'];
    locationLabel: string;
    body: string;
    imageUrl: string;
    turnstileToken?: string;
  },
  accessToken?: string
): Promise<CommunityPostRecord> {
  const res = await fetch('/api/community/posts', {
    method: 'POST',
    headers: buildCommunityWriteHeaders(accessToken),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Gagal menerbitkan momen lapangan.');
  }
  const data = (await res.json()) as { post: CommunityPostRecord };
  return data.post;
}

export async function toggleCommunityPostLike(
  postId: string,
  actorKey: string
): Promise<{ liked: boolean; likesCount: number }> {
  const res = await fetch(`/api/community/posts/${encodeURIComponent(postId)}/like`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ actorKey }),
  });
  if (!res.ok) throw new Error('Failed to toggle like');
  return (await res.json()) as { liked: boolean; likesCount: number };
}

export async function deleteCommunityPost(
  postId: string,
  actorKey: string,
  accessToken?: string
): Promise<void> {
  const headers: Record<string, string> = {};
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  const res = await fetch(
    `/api/community/posts/${encodeURIComponent(postId)}?actorKey=${encodeURIComponent(actorKey)}`,
    { method: 'DELETE', headers }
  );
  if (!res.ok) throw new Error('Failed to delete post');
}

export async function fetchCommunityProfiles(
  actorKey: string,
  accessToken?: string
): Promise<{ profiles: CommunityProfileRecord[]; myProfile: CommunityProfileRecord | null }> {
  const headers: Record<string, string> = {};
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  const res = await fetch(`/api/community/profiles?actorKey=${encodeURIComponent(actorKey)}`, {
    headers,
  });
  if (!res.ok) return { profiles: [], myProfile: null };
  return (await res.json()) as {
    profiles: CommunityProfileRecord[];
    myProfile: CommunityProfileRecord | null;
  };
}

export type FetchCommunityProfileResult =
  | {
      ok: true;
      accessMode: 'public' | 'owner' | 'unlisted';
      profile: CommunityProfileRecord;
      posts: CommunityPostRecord[];
      pins: CommunityMapPin[];
    }
  | {
      ok: false;
      locked: boolean;
      visibility?: PassportVisibility;
      error: string;
    };

export async function fetchCommunityProfileByHandle(
  handle: string,
  options?: { shareKey?: string; actorKey?: string; accessToken?: string }
): Promise<FetchCommunityProfileResult> {
  const qs = new URLSearchParams();
  if (options?.shareKey) qs.set('k', options.shareKey);
  if (options?.actorKey) qs.set('actorKey', options.actorKey);
  const query = qs.toString() ? `?${qs.toString()}` : '';
  const headers: Record<string, string> = {};
  if (options?.accessToken) headers.Authorization = `Bearer ${options.accessToken}`;

  const res = await fetch(`/api/community/profiles/${encodeURIComponent(handle)}${query}`, {
    headers,
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as {
      error?: string;
      locked?: boolean;
      visibility?: PassportVisibility;
    };
    return {
      ok: false,
      locked: Boolean(err.locked || res.status === 403),
      visibility: err.visibility,
      error: err.error || 'Profil tidak ditemukan',
    };
  }
  const data = (await res.json()) as {
    accessMode?: 'public' | 'owner' | 'unlisted';
    profile: CommunityProfileRecord;
    posts: CommunityPostRecord[];
    pins: CommunityMapPin[];
  };
  return {
    ok: true,
    accessMode: data.accessMode || 'public',
    profile: data.profile,
    posts: Array.isArray(data.posts) ? data.posts : [],
    pins: Array.isArray(data.pins) ? data.pins : [],
  };
}

export async function saveCommunityProfile(
  payload: {
    actorKey: string;
    authorName: string;
    handle: string;
    displayName: string;
    roleBadge: string;
    region: string;
    bio: string;
    links: CommunityBioLink[];
    visibility?: PassportVisibility;
    turnstileToken?: string;
  },
  accessToken?: string
): Promise<CommunityProfileRecord> {
  const res = await fetch('/api/community/profiles', {
    method: 'POST',
    headers: buildCommunityWriteHeaders(accessToken),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Gagal menyimpan Paspor Hijau.');
  }
  const data = (await res.json()) as { profile: CommunityProfileRecord };
  return data.profile;
}

export async function resetCommunityProfileShareToken(
  actorKey: string,
  accessToken?: string
): Promise<{ ok: boolean; handle: string; visibility: PassportVisibility; shareToken: string }> {
  const res = await fetch('/api/community/profiles/reset-token', {
    method: 'POST',
    headers: buildCommunityWriteHeaders(accessToken),
    body: JSON.stringify({ actorKey }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Gagal mereset tautan rahasia paspor.');
  }
  return (await res.json()) as {
    ok: boolean;
    handle: string;
    visibility: PassportVisibility;
    shareToken: string;
  };
}

export async function fetchCommunityChat(
  roomId: CommunityChatMessage['roomId'],
  since = ''
): Promise<{ messages: CommunityChatMessage[]; serverTime: string }> {
  const qs = new URLSearchParams({ room: roomId });
  if (since) qs.set('since', since);
  const res = await fetch(`/api/community/chat?${qs.toString()}`);
  if (!res.ok) return { messages: [], serverTime: new Date().toISOString() };
  return (await res.json()) as { messages: CommunityChatMessage[]; serverTime: string };
}

export async function sendCommunityChatMessage(
  payload: {
    roomId: CommunityChatMessage['roomId'];
    actorKey: string;
    authorName: string;
    authorHandle?: string;
    body: string;
    replyToId?: string | null;
    replyPreview?: string;
    turnstileToken?: string;
  },
  accessToken?: string
): Promise<CommunityChatMessage> {
  const res = await fetch('/api/community/chat', {
    method: 'POST',
    headers: buildCommunityWriteHeaders(accessToken),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Gagal mengirim pesan obrolan.');
  }
  const data = (await res.json()) as { message: CommunityChatMessage };
  return data.message;
}

export async function fetchCommunityPins(): Promise<CommunityMapPin[]> {
  const res = await fetch('/api/community/pins');
  if (!res.ok) return [];
  const data = (await res.json()) as { pins?: CommunityMapPin[] };
  return Array.isArray(data.pins) ? data.pins : [];
}

export async function createCommunityPin(
  payload: {
    actorKey: string;
    authorName: string;
    authorHandle?: string;
    title: string;
    category: CommunityMapPin['category'];
    province: string;
    lat: number;
    lng: number;
    summary: string;
    turnstileToken?: string;
  },
  accessToken?: string
): Promise<CommunityMapPin> {
  const res = await fetch('/api/community/pins', {
    method: 'POST',
    headers: buildCommunityWriteHeaders(accessToken),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Gagal menambahkan pin sebaran aksi.');
  }
  const data = (await res.json()) as { pin: CommunityMapPin };
  return data.pin;
}

export async function fetchCommunityChallenges(actorKey: string): Promise<{
  weekKey: string;
  myClaimedIds: string[];
  countsByChallenge: Record<string, number>;
  recentClaims: CommunityChallengeClaimRecord[];
  leaderboard: CommunityLeaderboardEntry[];
}> {
  const res = await fetch(`/api/community/challenges?actorKey=${encodeURIComponent(actorKey)}`);
  if (!res.ok) {
    return {
      weekKey: '',
      myClaimedIds: [],
      countsByChallenge: {},
      recentClaims: [],
      leaderboard: [],
    };
  }
  return (await res.json()) as {
    weekKey: string;
    myClaimedIds: string[];
    countsByChallenge: Record<string, number>;
    recentClaims: CommunityChallengeClaimRecord[];
    leaderboard: CommunityLeaderboardEntry[];
  };
}

export async function claimCommunityChallenge(
  payload: {
    challengeId: string;
    actorKey: string;
    authorName: string;
    authorHandle?: string;
    note: string;
    turnstileToken?: string;
  },
  accessToken?: string
): Promise<CommunityChallengeClaimRecord> {
  const res = await fetch('/api/community/challenges/claim', {
    method: 'POST',
    headers: buildCommunityWriteHeaders(accessToken),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Gagal mengklaim tantangan mingguan.');
  }
  const data = (await res.json()) as { claim: CommunityChallengeClaimRecord };
  return data.claim;
}



