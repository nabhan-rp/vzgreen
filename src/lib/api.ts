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
    localStorage.setItem(LOCAL_CARBON_KEY, JSON.stringify(entries.slice(0, 40)));
  } catch {
    // Ignore quota errors
  }
}

export async function fetchSummaryStats(): Promise<SummaryStats> {
  const res = await fetch('/api/summary');
  if (!res.ok) throw new Error('Failed to load summary');
  return (await res.json()) as SummaryStats;
}

export async function fetchCarbonLogs(actorKey: string): Promise<CarbonLogEntry[]> {
  try {
    const res = await fetch(`/api/carbon?actorKey=${encodeURIComponent(actorKey)}`);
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

export async function createCarbonLog(payload: {
  actorKey: string;
  actorType: 'guest' | 'sso';
  displayName: string;
  logDate: string;
  transportKg: number;
  energyKg: number;
  foodKg: number;
  wasteKg: number;
  note: string;
}): Promise<CarbonLogEntry> {
  const res = await fetch('/api/carbon', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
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

export async function deleteCarbonLog(id: string, actorKey: string): Promise<void> {
  const res = await fetch(
    `/api/carbon/${encodeURIComponent(id)}?actorKey=${encodeURIComponent(actorKey)}`,
    { method: 'DELETE' }
  );
  if (!res.ok) {
    throw new Error('Failed to delete carbon log');
  }
  const current = readLocalCarbonLogs(actorKey);
  writeLocalCarbonLogs(current.filter((item) => item.id !== id));
}

export async function fetchConservationPledges(
  actorKey: string
): Promise<{ counts: Record<string, number>; myPledges: string[] }> {
  const res = await fetch(`/api/conservation/pledges?actorKey=${encodeURIComponent(actorKey)}`);
  if (!res.ok) throw new Error('Failed to load pledges');
  return (await res.json()) as { counts: Record<string, number>; myPledges: string[] };
}

export async function submitConservationPledge(payload: {
  speciesId: string;
  actorKey: string;
  supporterName: string;
}): Promise<{ ok: boolean; alreadyPledged: boolean }> {
  const res = await fetch('/api/conservation/pledge', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('Failed to record pledge');
  return (await res.json()) as { ok: boolean; alreadyPledged: boolean };
}

export async function fetchGreenActions(
  actorKey: string
): Promise<{ actions: GreenActionItem[]; joinedIds: string[] }> {
  const res = await fetch(`/api/actions?actorKey=${encodeURIComponent(actorKey)}`);
  if (!res.ok) throw new Error('Failed to load community actions');
  return (await res.json()) as { actions: GreenActionItem[]; joinedIds: string[] };
}

export async function joinGreenAction(
  actionId: string,
  actorKey: string,
  participantName: string
): Promise<{ ok: boolean; alreadyJoined: boolean; currentVolunteers: number }> {
  const res = await fetch(`/api/actions/${encodeURIComponent(actionId)}/join`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ actorKey, participantName }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Failed to join action');
  }
  return (await res.json()) as { ok: boolean; alreadyJoined: boolean; currentVolunteers: number };
}

export async function createGreenAction(payload: {
  title: string;
  category: GreenActionItem['category'];
  region: string;
  eventDate: string;
  organizer: string;
  targetVolunteers: number;
  description: string;
  actorKey: string;
  turnstileToken: string;
}): Promise<GreenActionItem> {
  const res = await fetch('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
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
  targetType: 'species' | 'article';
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

export async function createConservationArticle(payload: {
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
}): Promise<ConservationArticle> {
  const res = await fetch('/api/conservation/articles', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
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

export async function createCommunitySpecies(payload: {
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
}): Promise<CommunitySpeciesItem> {
  const res = await fetch('/api/conservation/species', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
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
  targetType: 'species' | 'article',
  targetId: string,
  actorKey: string
): Promise<ConservationComment[]> {
  const params = new URLSearchParams({ targetType, targetId, actorKey });
  const res = await fetch(`/api/conservation/comments?${params.toString()}`);
  if (!res.ok) return [];
  const data = (await res.json()) as { comments?: ConservationComment[] };
  return Array.isArray(data.comments) ? data.comments : [];
}

export async function createComment(payload: {
  targetType: 'species' | 'article';
  targetId: string;
  parentId?: string | null;
  actorKey: string;
  actorType: 'guest' | 'sso';
  authorName: string;
  authorAvatar: string;
  body: string;
}): Promise<ConservationComment> {
  const res = await fetch('/api/conservation/comments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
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

export async function deleteComment(commentId: string, actorKey: string): Promise<void> {
  const res = await fetch(
    `/api/conservation/comments/${encodeURIComponent(commentId)}?actorKey=${encodeURIComponent(actorKey)}`,
    { method: 'DELETE' }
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

