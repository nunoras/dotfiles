import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";
import { StringEnum } from "@mariozechner/pi-ai";
import { Type } from "typebox";

interface YtDlpVideo {
	id?: string;
	webpage_url?: string;
	title?: string;
	duration?: number;
	view_count?: number;
	upload_date?: string;
	channel?: string;
	uploader?: string;
	thumbnail?: string;
}

interface VideoResult {
	url: string;
	title: string;
	duration: number | null;
	duration_str: string;
	views: number | null;
	upload_date: string;
	channel: string;
	thumbnail: string;
}

function formatDuration(seconds: number): string {
	if (!isFinite(seconds) || seconds < 0) return "?:??";
	const h = Math.floor(seconds / 3600);
	const m = Math.floor((seconds % 3600) / 60);
	const s = Math.floor(seconds % 60);
	if (h > 0) {
		return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
	}
	return `${m}:${String(s).padStart(2, "0")}`;
}

function reformatDate(raw: string): string {
	if (raw.length !== 8) return raw;
	return `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`;
}

function getCutoffDateRaw(filter: "day" | "week" | "month" | "year"): string {
	const daysAgo = { day: 1, week: 7, month: 30, year: 365 }[filter];
	const cutoff = new Date();
	cutoff.setDate(cutoff.getDate() - daysAgo);
	const y = cutoff.getFullYear();
	const m = String(cutoff.getMonth() + 1).padStart(2, "0");
	const d = String(cutoff.getDate()).padStart(2, "0");
	return `${y}${m}${d}`;
}

function mapVideo(raw: YtDlpVideo): VideoResult {
	const id = raw.id ?? "";
	const url = raw.webpage_url ?? (id ? `https://www.youtube.com/watch?v=${id}` : "");
	const thumbnail = raw.thumbnail ?? (id ? `https://i.ytimg.com/vi/${id}/maxresdefault.jpg` : "");
	const duration = typeof raw.duration === "number" && raw.duration >= 0 ? raw.duration : null;

	return {
		url,
		title: raw.title ?? "(no title)",
		duration,
		duration_str: duration !== null ? formatDuration(duration) : "?:??",
		views: typeof raw.view_count === "number" ? raw.view_count : null,
		upload_date: raw.upload_date ? reformatDate(raw.upload_date) : "",
		channel: raw.channel ?? raw.uploader ?? "",
		thumbnail,
	};
}

function buildSummary(results: VideoResult[], query: string): string {
	if (results.length === 0) return `No results found for "${query}".`;

	const lines = results.map((v, i) => {
		const views = v.views !== null ? v.views.toLocaleString() : "?";
		return [
			`${i + 1}. ${v.title}`,
			`   URL:      ${v.url}`,
			`   Duration: ${v.duration_str}   Views: ${views}`,
			`   Channel:  ${v.channel || "?"}   Uploaded: ${v.upload_date || "?"}`,
		].join("\n");
	});

	return lines.join("\n\n");
}

export default function (pi: ExtensionAPI) {
	pi.registerTool({
		name: "youtube_search",
		label: "YouTube Search",

		description:
			"Search YouTube for videos using yt-dlp and return structured metadata. " +
			"Returns title, URL, duration, view count, channel, upload date, and thumbnail. " +
			"Supports optional filters for duration range and upload recency. " +
			"Requires yt-dlp to be installed (brew install yt-dlp).",

		promptSnippet: "Search YouTube videos and return structured metadata (title, URL, duration, views, thumbnail)",

		parameters: Type.Object({
			query: Type.String({
				description: "YouTube search query",
			}),

			max_results: Type.Optional(
				Type.Number({
					description: "Maximum number of results to return. Defaults to 5, maximum 20.",
					minimum: 1,
					maximum: 20,
				}),
			),

			min_duration: Type.Optional(
				Type.Number({
					description: "Minimum video duration in seconds. Applied client-side after fetching results.",
					minimum: 0,
				}),
			),

			max_duration: Type.Optional(
				Type.Number({
					description: "Maximum video duration in seconds. Applied client-side after fetching results.",
					minimum: 0,
				}),
			),

			upload_date: Type.Optional(
				StringEnum(["day", "week", "month", "year"] as const),
			),
		}),

		async execute(_toolCallId, params, signal, onUpdate, _ctx) {
			const query = params.query as string;
			const maxResults = Math.round(Math.min(Math.max((params.max_results as number | undefined) ?? 5, 1), 20));
			const minDuration = params.min_duration as number | undefined;
			const maxDuration = params.max_duration as number | undefined;
			const uploadDateFilter = params.upload_date as "day" | "week" | "month" | "year" | undefined;

			onUpdate?.({
				content: [
					{
						type: "text",
						text: `Searching YouTube for "${query}" (up to ${maxResults} results)…`,
					},
				],
			});

			const searchTarget = `ytsearch${maxResults}:${query}`;
			const args = ["--dump-json", "--no-download", searchTarget];

			let execResult: Awaited<ReturnType<typeof pi.exec>>;
			try {
				execResult = await pi.exec("yt-dlp", args, {
					signal,
					timeout: 30_000,
				});
			} catch (err) {
				const msg = err instanceof Error ? err.message : String(err);

				if (msg.includes("ENOENT") || msg.includes("not found") || msg.includes("No such file")) {
					throw new Error(
						"yt-dlp is not installed or not in PATH.\n" +
							"Install it with:\n" +
							"  brew install yt-dlp\n" +
							"  OR: pip install yt-dlp",
					);
				}

				throw new Error(`yt-dlp execution failed: ${msg}`);
			}

			if (execResult.killed) {
				throw new Error("yt-dlp was killed (timed out or aborted). Try a more specific query or fewer results.");
			}

			const stdout = (execResult.stdout ?? "").trim();

			if (!stdout) {
				const stderr = (execResult.stderr ?? "").toLowerCase();
				if (stderr.includes("command not found") || stderr.includes("not found")) {
					throw new Error(
						"yt-dlp is not installed or not in PATH.\n" +
							"Install it with:\n" +
							"  brew install yt-dlp\n" +
							"  OR: pip install yt-dlp",
					);
				}
				return {
					content: [{ type: "text", text: `No results found for "${query}".` }],
					details: { results: [], query, totalBeforeFilter: 0 },
				};
			}

			const rawLines = stdout.split("\n").filter((l) => l.trim().startsWith("{"));
			const videos: VideoResult[] = [];

			for (const line of rawLines) {
				try {
					const raw = JSON.parse(line) as YtDlpVideo;
					videos.push(mapVideo(raw));
				} catch {
				}
			}

			let filtered = videos;

			if (minDuration !== undefined) {
				filtered = filtered.filter((v) => v.duration !== null && v.duration >= minDuration);
			}
			if (maxDuration !== undefined) {
				filtered = filtered.filter((v) => v.duration !== null && v.duration <= maxDuration);
			}

			if (uploadDateFilter) {
				const cutoff = getCutoffDateRaw(uploadDateFilter);
				filtered = filtered.filter((v) => {
					if (!v.upload_date) return false;
					const norm = v.upload_date.replace(/-/g, "");
					return norm >= cutoff;
				});
			}

			if (filtered.length === 0) {
				const msg =
					videos.length > 0
						? `Found ${videos.length} result(s) for "${query}" but none passed the filters ` +
							`(min_duration=${minDuration ?? "—"}, max_duration=${maxDuration ?? "—"}, ` +
							`upload_date=${uploadDateFilter ?? "—"}).`
						: `No results found for "${query}".`;

				return {
					content: [{ type: "text", text: msg }],
					details: { results: [], query, totalBeforeFilter: videos.length },
				};
			}

			const summary = buildSummary(filtered, query);

			return {
				content: [
					{
						type: "text",
						text:
							`Found ${filtered.length} result(s) for "${query}"` +
							(filtered.length < videos.length ? ` (${videos.length} before filters)` : "") +
							`:\n\n${summary}`,
					},
				],
				details: {
					results: filtered,
					query,
					totalBeforeFilter: videos.length,
				},
			};
		},
	});
}
