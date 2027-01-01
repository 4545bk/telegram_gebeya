import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { recordAdminAudit } from "@/lib/admin-audit";

export const dynamic = "force-dynamic";

const ALLOWED_MODES = new Set([
  "sync",
  "hot-sync",
  "repoll-sold",
  "discover-promote",
]);

const REPO_SLUG =
  process.env.GITHUB_REPO_SLUG?.trim() || "4545bk/telegram_gebeya";
const WORKFLOW_FILE = "ingest.yml";
const MANUAL_ACTIONS_URL = `https://github.com/${REPO_SLUG}/actions/workflows/${WORKFLOW_FILE}`;

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as { mode?: unknown };
  const mode =
    typeof body.mode === "string" && ALLOWED_MODES.has(body.mode)
      ? body.mode
      : "sync";

  const token = process.env.GITHUB_WORKFLOW_TOKEN?.trim();
  if (!token) {
    return NextResponse.json({
      ok: false,
      needsManualTrigger: true,
      manualUrl: MANUAL_ACTIONS_URL,
      message:
        "Add GITHUB_WORKFLOW_TOKEN in Vercel for 1-click API dispatch, or trigger directly on GitHub Actions.",
    });
  }

  try {
    const res = await fetch(
      `https://api.github.com/repos/${REPO_SLUG}/actions/workflows/${WORKFLOW_FILE}/dispatches`,
      {
        method: "POST",
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${token}`,
          "User-Agent": "hulutera-admin",
          "X-GitHub-Api-Version": "2022-11-28",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ref: "main",
          inputs: { mode },
        }),
      }
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return NextResponse.json(
        {
          ok: false,
          manualUrl: MANUAL_ACTIONS_URL,
          error: `GitHub API returned HTTP ${res.status}${errText ? `: ${errText.slice(0, 140)}` : ""}`,
        },
        { status: 502 }
      );
    }

    void recordAdminAudit({
      action: "sync.trigger_workflow",
      target: mode,
      details: `Dispatched ${WORKFLOW_FILE} (${mode}) on main`,
      request,
    });

    return NextResponse.json({
      ok: true,
      mode,
      actionsUrl: MANUAL_ACTIONS_URL,
      message: `Dispatched GitHub Actions (${mode})! Fresh listings will appear in ~1–2 minutes.`,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to reach GitHub API";
    return NextResponse.json(
      { ok: false, manualUrl: MANUAL_ACTIONS_URL, error: message },
      { status: 502 }
    );
  }
}
