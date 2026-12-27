import { writeFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const USERNAME = process.env.PROFILE_USERNAME || "Himi233";
const TOKEN = process.env.GITHUB_TOKEN || "";
const API_BASE = "https://api.github.com";
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

async function request(path) {
	const headers = {
		Accept: "application/vnd.github+json",
		"User-Agent": "himi-profile-stats",
		"X-GitHub-Api-Version": "2022-11-28",
	};
	if (TOKEN) {
		headers.Authorization = `Bearer ${TOKEN}`;
	}

	const response = await fetch(`${API_BASE}${path}`, { headers });
	if (!response.ok) {
		throw new Error(`GitHub API ${response.status} for ${path}`);
	}
	return response.json();
}

async function fetchAllRepos() {
	const repos = [];
	for (let page = 1; page <= 10; page += 1) {
		const batch = await request(
			`/users/${USERNAME}/repos?per_page=100&page=${page}&type=owner&sort=updated`,
		);
		repos.push(...batch);
		if (batch.length < 100) break;
	}
	return repos;
}

function escapeXml(value) {
	return String(value)
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&apos;");
}

function formatNumber(value) {
	return new Intl.NumberFormat("en-US").format(Number(value) || 0);
}

function buildSvg(stats, theme) {
	const labels = [
		["公开仓库", formatNumber(stats.publicRepos)],
		["获赞", formatNumber(stats.stars)],
		["关注者", formatNumber(stats.followers)],
		["正在关注", formatNumber(stats.following)],
	];

	const cards = labels
		.map(([label, value], index) => {
			const x = 40 + index * 198;
			return `<g>
    <rect x="${x}" y="104" width="186" height="82" rx="14" fill="${theme.card}" stroke="${theme.cardBorder}" />
    <text x="${x + 24}" y="140" font-size="28" font-weight="700" fill="${theme.accent}">${escapeXml(value)}</text>
    <text x="${x + 24}" y="165" font-size="13" letter-spacing="0.4" fill="${theme.muted}">${escapeXml(label)}</text>
  </g>`;
		})
		.join("\n  ");

	return `<svg xmlns="http://www.w3.org/2000/svg" width="860" height="232" viewBox="0 0 860 232" role="img" aria-label="Himi GitHub 公开统计">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${theme.bgStart}" />
      <stop offset="100%" stop-color="${theme.bgEnd}" />
    </linearGradient>
    <linearGradient id="glow" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${theme.glow}" stop-opacity="0.55" />
      <stop offset="100%" stop-color="${theme.glow}" stop-opacity="0" />
    </linearGradient>
  </defs>
  <rect width="860" height="232" rx="20" fill="url(#bg)" />
  <circle cx="790" cy="20" r="145" fill="url(#glow)" />
  <rect x="1" y="1" width="858" height="230" rx="19" fill="none" stroke="${theme.border}" />
  <text x="40" y="49" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans SC', sans-serif" font-size="26" font-weight="700" fill="${theme.text}">Himi · GitHub Stats</text>
  <text x="40" y="73" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans SC', sans-serif" font-size="13" fill="${theme.muted}">Developer · UI/UX · Frontend &amp; .NET</text>
  <text x="820" y="46" text-anchor="end" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans SC', sans-serif" font-size="12" fill="${theme.muted}">Since ${escapeXml(stats.since)}</text>
  <text x="820" y="68" text-anchor="end" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans SC', sans-serif" font-size="11" fill="${theme.muted}">Updated ${escapeXml(stats.updated)}</text>
  ${cards}
  <text x="40" y="212" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans SC', sans-serif" font-size="11" fill="${theme.muted}">Public GitHub data only · github.com/${escapeXml(USERNAME)}</text>
</svg>
`;
}

const themes = {
	light: {
		bgStart: "#f6fafc",
		bgEnd: "#e6f1f7",
		border: "#c7dce8",
		card: "#ffffff",
		cardBorder: "#d4e5ef",
		text: "#17384a",
		muted: "#5c7787",
		accent: "#326483",
		glow: "#a7cbe7",
	},
	dark: {
		bgStart: "#0f1821",
		bgEnd: "#162633",
		border: "#2a4355",
		card: "#192a38",
		cardBorder: "#2e4b60",
		text: "#e5f2fb",
		muted: "#9bb5c7",
		accent: "#a7cbe7",
		glow: "#326483",
	},
};

async function main() {
	const [user, repos] = await Promise.all([
		request(`/users/${USERNAME}`),
		fetchAllRepos(),
	]);

	const stats = {
		publicRepos: user.public_repos ?? repos.length,
		stars: repos.reduce((total, repo) => total + (repo.stargazers_count || 0), 0),
		followers: user.followers || 0,
		following: user.following || 0,
		since: new Date(user.created_at).getUTCFullYear(),
		updated: new Date().toISOString().slice(0, 10),
	};

	await mkdir(resolve(ROOT, "profile"), { recursive: true });
	await Promise.all([
		writeFile(resolve(ROOT, "profile/stats.svg"), buildSvg(stats, themes.light), "utf8"),
		writeFile(resolve(ROOT, "profile/stats-dark.svg"), buildSvg(stats, themes.dark), "utf8"),
	]);

	console.log(
		`Updated profile stats for ${USERNAME}: repos=${stats.publicRepos}, stars=${stats.stars}, followers=${stats.followers}, following=${stats.following}`,
	);
}

main().catch((error) => {
	console.error(error);
	process.exitCode = 1;
});