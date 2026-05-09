import http from "node:http";
import path from "node:path";
import { promises as fs } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDir = path.join(__dirname, "public");
const projectsRoot = path.resolve("/Users/raghunathvenkataramanathummisi/Downloads/Projects");
const metadataPath = path.join(__dirname, "project-metadata.json");
const port = Number(process.env.PORT || 4317);
const releaseInfo = {
  name: "Repo Intelligence",
  version: "2.0.0",
  releasedOn: "2026-05-03",
  included: [
    "Important update ranking from recent git commits and local repo changes",
    "Noise suppression for lockfiles, generated assets, logs, and vendor folders",
    "Leadership-ready summaries that explain what changed and why it matters",
  ],
  why: [
    "Moves the product from passive tracking to evidence-backed prioritization",
    "Surfaces meaningful engineering movement without relying on ticket hygiene",
    "Creates a commercial wedge around repo-aware weekly status generation",
  ],
};
const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon",
};

function run(command, args, cwd) {
  return execFileAsync(command, args, { cwd, maxBuffer: 1024 * 1024 * 8 });
}

function safeParseJson(input) {
  try {
    return JSON.parse(input);
  } catch {
    return null;
  }
}

function normalizeDate(value) {
  if (!value) {
    return null;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date.toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
}

function humanizeRelative(dateValue) {
  if (!dateValue) {
    return "Unknown";
  }

  const now = Date.now();
  const timestamp = new Date(dateValue).getTime();
  if (Number.isNaN(timestamp)) {
    return "Unknown";
  }

  const diffHours = Math.max(0, Math.round((now - timestamp) / (1000 * 60 * 60)));
  if (diffHours < 1) {
    return "Within the last hour";
  }
  if (diffHours < 24) {
    return `${diffHours}h ago`;
  }

  const diffDays = Math.round(diffHours / 24);
  return `${diffDays}d ago`;
}

function safeTimestamp(value) {
  if (!value) {
    return null;
  }

  const timestamp = new Date(value).getTime();
  return Number.isNaN(timestamp) ? null : timestamp;
}

function unique(items) {
  return [...new Set(items.filter(Boolean))];
}

function classifyArea(filePath = "", subject = "") {
  const target = `${filePath} ${subject}`.toLowerCase();
  if (/(auth|login|signup|session|oauth|jwt|permission)/.test(target)) {
    return "Auth";
  }
  if (/(billing|payment|invoice|stripe|subscription)/.test(target)) {
    return "Billing";
  }
  if (/(deploy|infra|terraform|docker|k8s|helm|nginx|aws|cloudfront)/.test(target)) {
    return "Infra";
  }
  if (/(api|backend|server|worker|service|queue|webhook|db|database|prisma|migration)/.test(target)) {
    return "Backend";
  }
  if (/(mobile|ios|android|expo)/.test(target)) {
    return "Mobile";
  }
  if (/(ui|frontend|page|component|styles|css|tailwind|view)/.test(target)) {
    return "UI";
  }
  if (/(docs|readme|changelog|spec|strategy)/.test(target)) {
    return "Docs";
  }
  if (/(test|spec|playwright|cypress|jest|vitest)/.test(target)) {
    return "Tests";
  }
  return "Core";
}

function isNoiseFile(filePath = "") {
  const target = filePath.toLowerCase();
  return (
    /(^|\/)(node_modules|dist|build|coverage|test-results|\.git|\.next)\//.test(target) ||
    /\.(log|tmp|lockb|db-shm|db-wal)$/.test(target) ||
    /(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock)$/.test(target)
  );
}

function fileImpactScore(filePath = "", subject = "") {
  const target = `${filePath} ${subject}`.toLowerCase();
  let score = 1;

  if (isNoiseFile(filePath)) {
    return -2;
  }
  if (/(fix|hotfix|incident|outage|security|auth|payment|billing|migration|release)/.test(target)) {
    score += 5;
  }
  if (/(infra|deploy|terraform|docker|k8s|helm|webhook|queue|worker)/.test(target)) {
    score += 3;
  }
  if (/(api|backend|service|provider|routing)/.test(target)) {
    score += 2;
  }
  if (/(ui|frontend|page|component|mobile)/.test(target)) {
    score += 1;
  }
  if (/(readme|docs|strategy|changelog)/.test(target)) {
    score -= 1;
  }

  return score;
}

function summarizeWhy(areas, subject, hasDirtyChanges) {
  const reasons = [];
  if (areas.includes("Auth")) {
    reasons.push("Touches authentication or access control");
  }
  if (areas.includes("Billing")) {
    reasons.push("Impacts revenue or subscription flows");
  }
  if (areas.includes("Infra")) {
    reasons.push("Affects deployment, operations, or runtime infrastructure");
  }
  if (areas.includes("Backend")) {
    reasons.push("Changes service-side behavior or integrations");
  }
  if (areas.includes("UI")) {
    reasons.push("Changes visible product behavior");
  }
  if (areas.includes("Mobile")) {
    reasons.push("Touches mobile delivery surfaces");
  }
  if (/fix|incident|hotfix|outage|security/.test(subject.toLowerCase())) {
    reasons.push("Looks like a fix or risk-reduction change");
  }
  if (hasDirtyChanges) {
    reasons.push("Includes uncommitted local work");
  }
  return reasons.slice(0, 2);
}

function buildPriorityLabel(score) {
  if (score >= 9) {
    return "Critical";
  }
  if (score >= 6) {
    return "High";
  }
  if (score >= 3) {
    return "Medium";
  }
  return "Low";
}

async function pathExists(targetPath) {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

async function readJsonBody(request) {
  const chunks = [];
  for await (const chunk of request) {
    chunks.push(chunk);
  }

  if (!chunks.length) {
    return {};
  }

  const raw = Buffer.concat(chunks).toString("utf8");
  return safeParseJson(raw) ?? {};
}

async function readProjectMetadata() {
  if (!(await pathExists(metadataPath))) {
    return { projects: {} };
  }

  const raw = await fs.readFile(metadataPath, "utf8");
  const parsed = safeParseJson(raw);
  if (!parsed || typeof parsed !== "object" || !parsed.projects || typeof parsed.projects !== "object") {
    return { projects: {} };
  }

  return parsed;
}

async function writeProjectMetadata(metadata) {
  await fs.writeFile(metadataPath, `${JSON.stringify(metadata, null, 2)}\n`, "utf8");
}

async function collectDirtyChanges(projectDir) {
  try {
    const { stdout } = await run("git", ["status", "--porcelain"], projectDir);
    const lines = stdout.split("\n").map((line) => line.trim()).filter(Boolean);
    const files = lines
      .map((line) => line.replace(/^[A-Z?]+\s+/, ""))
      .filter((filePath) => filePath && !isNoiseFile(filePath));

    return {
      count: files.length,
      files: files.slice(0, 12),
    };
  } catch {
    return {
      count: 0,
      files: [],
    };
  }
}

async function collectRecentGitCommits(projectDir) {
  try {
    const { stdout } = await run(
      "git",
      ["log", "-n", "6", "--date=iso-strict", "--pretty=format:__COMMIT__%n%H%n%h%n%cd%n%s", "--name-only"],
      projectDir,
    );
    const blocks = stdout.split("__COMMIT__").map((block) => block.trim()).filter(Boolean);

    return blocks.map((block) => {
      const lines = block.split("\n").map((line) => line.trim());
      const [commit, shortHash, committedAt, subject, ...rawFiles] = lines;
      const files = rawFiles.filter((filePath) => filePath && !isNoiseFile(filePath));
      return {
        commit,
        shortHash,
        committedAt,
        subject,
        files,
      };
    });
  } catch {
    return [];
  }
}

function scoreCommit(commit, dirtyChanges) {
  const fileScores = commit.files.map((filePath) => fileImpactScore(filePath, commit.subject));
  const positiveScores = fileScores.filter((score) => score > 0);
  const areaSet = unique(commit.files.map((filePath) => classifyArea(filePath, commit.subject)));
  let score = positiveScores.reduce((sum, value) => sum + value, 0);

  if (!commit.files.length) {
    score += fileImpactScore("", commit.subject);
  }
  if (areaSet.length > 1) {
    score += 2;
  }
  if (dirtyChanges.count > 0) {
    score += 1;
  }

  return {
    score,
    areas: areaSet.length ? areaSet : [classifyArea("", commit.subject)],
  };
}

function formatEvidence(commit, dirtyChanges) {
  const evidence = [];
  if (commit.shortHash) {
    evidence.push(commit.shortHash);
  }
  if (commit.files.length) {
    evidence.push(`${commit.files.length} meaningful file changes`);
  }
  if (dirtyChanges.count > 0) {
    evidence.push(`${dirtyChanges.count} local uncommitted files`);
  }
  return evidence;
}

function buildReleaseNarrative(projectName, topUpdate) {
  return {
    title: `${projectName} intelligence brief`,
    included: [
      topUpdate.title,
      ...topUpdate.areas.slice(0, 2).map((area) => `${area} changes detected`),
    ],
    why: topUpdate.why.length ? topUpdate.why : ["Recent repo activity suggests material product movement"],
  };
}

async function collectRepoIntelligence(projectDir) {
  if (!(await pathExists(path.join(projectDir, ".git")))) {
    return {
      branch: null,
      dirtyChanges: { count: 0, files: [] },
      importantUpdates: [],
      summary: "No git repository detected.",
      releaseNarrative: null,
    };
  }

  const dirtyChanges = await collectDirtyChanges(projectDir);
  const commits = await collectRecentGitCommits(projectDir);
  const ranked = commits
    .map((commit) => {
      const { score, areas } = scoreCommit(commit, dirtyChanges);
      const why = summarizeWhy(areas, commit.subject, dirtyChanges.count > 0);
      return {
        title: commit.subject,
        committedAt: commit.committedAt,
        latestRef: commit.shortHash,
        files: commit.files.slice(0, 5),
        score,
        priority: buildPriorityLabel(score),
        areas,
        why,
        evidence: formatEvidence(commit, dirtyChanges),
      };
    })
    .filter((item) => item.score > 0)
    .sort((left, right) => right.score - left.score || new Date(right.committedAt).getTime() - new Date(left.committedAt).getTime())
    .slice(0, 3);

  if (dirtyChanges.count > 0) {
    const dirtyAreas = unique(dirtyChanges.files.map((filePath) => classifyArea(filePath, "")));
    ranked.unshift({
      title: "Uncommitted local work in progress",
      committedAt: new Date().toISOString(),
      latestRef: "working-tree",
      files: dirtyChanges.files.slice(0, 5),
      score: 7 + Math.min(dirtyChanges.count, 4),
      priority: dirtyChanges.count > 5 ? "Critical" : "High",
      areas: dirtyAreas.length ? dirtyAreas : ["Core"],
      why: ["Local changes may not be visible in the issue tracker", "Good candidate for leadership review before release"],
      evidence: [`${dirtyChanges.count} uncommitted files`, ...dirtyChanges.files.slice(0, 2)],
    });
  }

  ranked.sort((left, right) => right.score - left.score);
  const topUpdate = ranked[0] || null;

  let branch = null;
  try {
    const { stdout } = await run("git", ["branch", "--show-current"], projectDir);
    branch = stdout.trim() || null;
  } catch {
    branch = null;
  }

  return {
    branch,
    dirtyChanges,
    importantUpdates: ranked.slice(0, 3),
    summary: topUpdate
      ? `${topUpdate.priority} priority: ${topUpdate.title}`
      : dirtyChanges.count > 0
        ? "Local repo changes detected."
        : "No high-signal updates detected in recent repo history.",
    releaseNarrative: topUpdate ? buildReleaseNarrative(path.basename(projectDir), topUpdate) : null,
  };
}

function scoreVersionCandidate(candidate) {
  const relativePath = candidate.source;
  let score = 0;

  if (!relativePath.includes("/")) {
    score += 200;
  }

  const prioritySegments = ["app", "ui", "frontend", "backend", "mobile", "cli", "website"];
  for (const [index, segment] of prioritySegments.entries()) {
    if (relativePath.startsWith(`${segment}/`)) {
      score += 120 - index * 10;
    }
  }

  if (relativePath.endsWith("package.json")) {
    score += 30;
  }
  if (relativePath.endsWith("pyproject.toml")) {
    score += 24;
  }
  if (relativePath.endsWith("Cargo.toml")) {
    score += 18;
  }
  if (relativePath.endsWith("composer.json")) {
    score += 12;
  }

  score -= relativePath.split("/").length * 3;
  return score;
}

async function extractVersionFromFile(filePath, relativePath) {
  const raw = await fs.readFile(filePath, "utf8");

  if (relativePath.endsWith("package.json") || relativePath.endsWith("composer.json")) {
    const parsed = safeParseJson(raw);
    if (!parsed?.version) {
      return null;
    }

    return {
      version: parsed.version,
      source: relativePath,
      label: parsed.name || path.dirname(relativePath) || "root",
    };
  }

  const match = raw.match(/^\s*version\s*=\s*["']([^"']+)["']/m);
  if (!match) {
    return null;
  }

  return {
    version: match[1],
    source: relativePath,
    label: path.dirname(relativePath) === "." ? path.basename(relativePath) : path.dirname(relativePath),
  };
}

async function collectVersion(projectDir) {
  try {
    const { stdout } = await run(
      "find",
      [
        projectDir,
        "-type",
        "f",
        "(",
        "-name",
        "package.json",
        "-o",
        "-name",
        "pyproject.toml",
        "-o",
        "-name",
        "Cargo.toml",
        "-o",
        "-name",
        "composer.json",
        ")",
        "!",
        "-path",
        "*/node_modules/*",
        "!",
        "-path",
        "*/.git/*",
        "!",
        "-path",
        "*/.next/*",
        "!",
        "-path",
        "*/dist/*",
        "!",
        "-path",
        "*/build/*",
        "-print0",
      ],
      __dirname,
    );

    const files = stdout.split("\0").filter(Boolean);
    const versions = [];

    for (const filePath of files.slice(0, 200)) {
      const relativePath = path.relative(projectDir, filePath);
      const parsed = await extractVersionFromFile(filePath, relativePath);
      if (parsed) {
        versions.push(parsed);
      }
    }

    if (!versions.length) {
      return {
        version: "n/a",
        source: "No version file",
        details: [],
      };
    }

    versions.sort((left, right) => scoreVersionCandidate(right) - scoreVersionCandidate(left));
    const primary = versions[0];

    return {
      version: primary.version,
      source: primary.source,
      details: versions.slice(0, 6),
    };
  } catch {
    return {
      version: "n/a",
      source: "No version file",
      details: [],
    };
  }
}

async function collectNewestFile(projectDir) {
  try {
    const { stdout } = await run(
      "find",
      [
        projectDir,
        "-type",
        "f",
        "!",
        "-path",
        "*/node_modules/*",
        "!",
        "-path",
        "*/.git/*",
        "!",
        "-path",
        "*/.next/*",
        "!",
        "-path",
        "*/dist/*",
        "!",
        "-path",
        "*/build/*",
        "!",
        "-path",
        "*/coverage/*",
        "!",
        "-path",
        "*/test-results/*",
        "!",
        "-name",
        "*.log",
        "!",
        "-name",
        "*.db-shm",
        "!",
        "-name",
        "*.db-wal",
        "!",
        "-name",
        "*.tmp",
        "-print0",
      ],
      __dirname,
    );

    const files = stdout.split("\0").filter(Boolean);
    if (!files.length) {
      return null;
    }

    let newest = null;
    for (const filePath of files.slice(0, 3000)) {
      const stats = await fs.stat(filePath);
      if (!newest || stats.mtimeMs > newest.mtimeMs) {
        newest = {
          filePath,
          mtimeMs: stats.mtimeMs,
        };
      }
    }

    if (!newest) {
      return null;
    }

    return {
      path: path.relative(projectDir, newest.filePath),
      modifiedAt: new Date(newest.mtimeMs).toISOString(),
    };
  } catch {
    return null;
  }
}

async function collectGitDetails(projectDir) {
  if (!(await pathExists(path.join(projectDir, ".git")))) {
    return null;
  }

  try {
    const { stdout } = await run(
      "git",
      ["log", "-1", "--date=iso-strict", "--pretty=format:%H%n%h%n%cd%n%s"],
      projectDir,
    );
    const [commit, shortHash, committedAt, subject] = stdout.split("\n");
    return {
      commit,
      shortHash,
      committedAt,
      subject,
    };
  } catch {
    return null;
  }
}

async function collectProject(projectDir, manualEntry = {}) {
  const name = path.basename(projectDir);
  const stats = await fs.stat(projectDir);
  const git = await collectGitDetails(projectDir);
  const intelligence = await collectRepoIntelligence(projectDir);
  const version = await collectVersion(projectDir);
  const newestFile = await collectNewestFile(projectDir);
  const gitTimestamp = safeTimestamp(git?.committedAt);
  const fileTimestamp = safeTimestamp(newestFile?.modifiedAt);
  const directoryTimestamp = safeTimestamp(stats.mtime.toISOString());
  const latestTimestamp = Math.max(gitTimestamp ?? 0, fileTimestamp ?? 0, directoryTimestamp ?? 0);
  const lastActivityAt = new Date(latestTimestamp).toISOString();
  const activityIso = normalizeDate(lastActivityAt);
  const todayIso = new Date().toLocaleDateString("en-CA", {
    timeZone: "America/Los_Angeles",
  });
  const updatedToday = activityIso === todayIso;

  return {
    name,
    version: version.version,
    versionSource: version.source,
    versionDetails: version.details,
    intelligence,
    status: updatedToday ? "Updated today" : "No update today",
    freshness: updatedToday ? "live" : "stale",
    updatedToday,
    lastActivityAt,
    lastActivityLabel: humanizeRelative(lastActivityAt),
    whatsNew:
      intelligence.importantUpdates[0]?.title ||
      git?.subject ||
      (newestFile ? `Latest file change in ${newestFile.path}` : "No recent change detected"),
    latestRef: intelligence.importantUpdates[0]?.latestRef || git?.shortHash || newestFile?.path || "n/a",
    latestFile: newestFile?.path || null,
    git,
    rootPath: projectDir,
    manual: {
      manualStatus: manualEntry.manualStatus || "Unspecified",
      owner: manualEntry.owner || "",
      priority: manualEntry.priority || "Normal",
      nextStep: manualEntry.nextStep || "",
      note: manualEntry.note || "",
      updatedAt: manualEntry.updatedAt || null,
    },
  };
}

async function collectProjects() {
  const metadata = await readProjectMetadata();
  const entries = await fs.readdir(projectsRoot, { withFileTypes: true });
  const projectDirs = entries
    .filter((entry) => entry.isDirectory())
    .filter((entry) => entry.name !== "Project_Status")
    .map((entry) => path.join(projectsRoot, entry.name));

  const projects = await Promise.all(
    projectDirs.map((projectDir) => collectProject(projectDir, metadata.projects[path.basename(projectDir)])),
  );
  projects.sort((left, right) => {
    if (left.updatedToday !== right.updatedToday) {
      return Number(right.updatedToday) - Number(left.updatedToday);
    }
    return new Date(right.lastActivityAt).getTime() - new Date(left.lastActivityAt).getTime();
  });

  const summary = {
    total: projects.length,
    updatedToday: projects.filter((project) => project.updatedToday).length,
    stale: projects.filter((project) => !project.updatedToday).length,
    readyToDemo: projects.filter((project) => project.manual.manualStatus === "Ready to demo").length,
    blocked: projects.filter((project) => project.manual.manualStatus === "Blocked").length,
    highSignal: projects.filter((project) => (project.intelligence.importantUpdates[0]?.score ?? 0) >= 6).length,
    asOf: new Date().toLocaleString("en-US", {
      timeZone: "America/Los_Angeles",
      dateStyle: "medium",
      timeStyle: "short",
    }),
  };

  return { summary, release: releaseInfo, projects };
}

async function serveFile(filePath, response) {
  try {
    const ext = path.extname(filePath).toLowerCase();
    const content = await fs.readFile(filePath);
    response.writeHead(200, { "Content-Type": mimeTypes[ext] || "application/octet-stream" });
    response.end(content);
  } catch {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Not found");
  }
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);

  if (url.pathname === "/api/projects") {
    try {
      const payload = await collectProjects();
      response.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      });
      response.end(JSON.stringify(payload, null, 2));
    } catch (error) {
      response.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
      response.end(
        JSON.stringify({
          error: "Failed to read projects",
          detail: error instanceof Error ? error.message : String(error),
        }),
      );
    }
    return;
  }

  if (url.pathname === "/api/project-metadata" && request.method === "POST") {
    try {
      const body = await readJsonBody(request);
      const projectName = typeof body.projectName === "string" ? body.projectName.trim() : "";
      if (!projectName) {
        response.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
        response.end(JSON.stringify({ error: "projectName is required" }));
        return;
      }

      const metadata = await readProjectMetadata();
      metadata.projects[projectName] = {
        manualStatus: typeof body.manualStatus === "string" && body.manualStatus ? body.manualStatus : "Unspecified",
        owner: typeof body.owner === "string" ? body.owner.trim() : "",
        priority: typeof body.priority === "string" && body.priority ? body.priority : "Normal",
        nextStep: typeof body.nextStep === "string" ? body.nextStep.trim() : "",
        note: typeof body.note === "string" ? body.note.trim() : "",
        updatedAt: new Date().toISOString(),
      };
      await writeProjectMetadata(metadata);

      response.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      response.end(JSON.stringify({ ok: true, project: metadata.projects[projectName] }));
    } catch (error) {
      response.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
      response.end(
        JSON.stringify({
          error: "Failed to save metadata",
          detail: error instanceof Error ? error.message : String(error),
        }),
      );
    }
    return;
  }

  const requestedPath = url.pathname === "/" ? "index.html" : url.pathname.replace(/^\/+/, "");
  const filePath = path.resolve(publicDir, requestedPath);
  if (!filePath.startsWith(publicDir)) {
    response.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Forbidden");
    return;
  }

  await serveFile(filePath, response);
});

server.listen(port, () => {
  console.log(`Project Status dashboard running at http://localhost:${port}`);
});
