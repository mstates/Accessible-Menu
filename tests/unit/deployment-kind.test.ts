import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  APP,
  deploymentKind,
  STORIES,
  TEAM,
} from "../a11y/deployment-kind.mjs";

// The gate's first question (D-251): which deployment a deployment_status
// event is for. The recorded files are what GitHub holds for three of this
// repository's deployments, read through its API on December 1, 2026: the
// two objects the event carries, trimmed to the fields a reader needs. The
// rest are those same objects with one thing changed, so each case says
// what it changes.

const root = fileURLToPath(new URL("../../", import.meta.url));
const fixtures = join(root, "tests/fixtures/deployment-status");
const modulePath = join(root, "tests/a11y/deployment-kind.mjs");

type Sender = { login: string; id: number; type: string };
type Event = {
  deployment: { environment: string; creator: Sender; [key: string]: unknown };
  deployment_status: {
    state: string;
    environment: string;
    environment_url: string | null;
    creator: Sender;
    [key: string]: unknown;
  };
};

function recorded(name: string): Event {
  return JSON.parse(readFileSync(join(fixtures, `${name}.json`), "utf8"));
}

const mainPreview = recorded("app-preview-main");
const branchPreview = recorded("app-preview-branch");
const productionFailure = recorded("app-production-failure");

const EN_DASH = String.fromCodePoint(0x2013);
const EM_DASH = String.fromCodePoint(0x2014);
const appUrl = mainPreview.deployment_status.environment_url;
const storiesUrl = `https://${STORIES}-abc123def-${TEAM}.vercel.app`;

// A recorded event with its environment's name, its address, or its sender
// changed. Vercel writes one name on both objects, so both take it.
function changed(
  base: Event,
  change: { environment?: string; url?: string | null; sender?: string },
): Event {
  const environment = change.environment ?? base.deployment_status.environment;
  const creator = change.sender
    ? { ...base.deployment_status.creator, login: change.sender }
    : base.deployment_status.creator;
  return {
    deployment: { ...base.deployment, environment, creator },
    deployment_status: {
      ...base.deployment_status,
      state: "success",
      environment,
      environment_url:
        change.url === undefined
          ? base.deployment_status.environment_url
          : change.url,
      creator,
    },
  };
}

// The condition a11y.yml held until this change, kept here only to show
// what it did with each event.
function oldCondition(event: Event): boolean {
  return (
    event.deployment_status.state === "success" &&
    event.deployment.environment === "Preview"
  );
}

describe("which deployment: the recorded events", () => {
  it("reads the recorded files as Vercel's own, with the address shape the rule expects", () => {
    for (const event of [mainPreview, branchPreview, productionFailure]) {
      expect(event.deployment.creator.login).toBe("vercel[bot]");
      expect(event.deployment_status.creator.login).toBe("vercel[bot]");
      expect(event.deployment_status.environment_url).toMatch(
        new RegExp(`^https://${APP}-[a-z0-9]{9}-${TEAM}\\.vercel\\.app$`),
      );
    }
  });

  it("runs the gate on the app's preview of a main commit, against its own address", () => {
    const verdict = deploymentKind(mainPreview);
    expect(verdict.kind).toBe("app-preview");
    expect(verdict.gate).toBe(true);
    expect(verdict.url).toBe(appUrl);
    expect(oldCondition(mainPreview)).toBe(true);
  });

  it("runs the gate on the app's preview of a branch", () => {
    const verdict = deploymentKind(branchPreview);
    expect(verdict.kind).toBe("app-preview");
    expect(verdict.gate).toBe(true);
    expect(verdict.url).toBe(branchPreview.deployment_status.environment_url);
  });

  it("runs nothing for a deployment that failed", () => {
    const verdict = deploymentKind(productionFailure);
    expect(verdict.kind).toBe("not-a-success");
    expect(verdict.gate).toBe(false);
  });
});

describe("which deployment: the app's preview once Vercel names it by project", () => {
  const names = [
    ["as Vercel writes it, with an en dash", `Preview ${EN_DASH} ${APP}`],
    ["with a hyphen", `Preview - ${APP}`],
    ["with an em dash", `Preview ${EM_DASH} ${APP}`],
    ["with no spaces", `Preview${EN_DASH}${APP}`],
  ] as const;

  it.each(names)("runs the gate, %s", (_label, environment) => {
    const event = changed(mainPreview, { environment });
    const verdict = deploymentKind(event);
    expect(verdict.kind).toBe("app-preview");
    expect(verdict.gate).toBe(true);
    expect(verdict.url).toBe(appUrl);
    // What the old condition did: every job skipped, and nothing failed.
    expect(oldCondition(event)).toBe(false);
  });
});

describe("which deployment: the stories project", () => {
  it("runs no gate on its preview under the plain name, where the old condition ran the gate against it", () => {
    const event = changed(mainPreview, { url: storiesUrl });
    const verdict = deploymentKind(event);
    expect(verdict.kind).toBe("stories-preview");
    expect(verdict.gate).toBe(false);
    expect(verdict.url).toBeNull();
    expect(oldCondition(event)).toBe(true);
  });

  it("runs no gate on its preview named by project", () => {
    const verdict = deploymentKind(
      changed(mainPreview, {
        environment: `Preview ${EN_DASH} ${STORIES}`,
        url: storiesUrl,
      }),
    );
    expect(verdict.kind).toBe("stories-preview");
    expect(verdict.gate).toBe(false);
  });
});

describe("which deployment: Production never runs the gate, whatever its address", () => {
  // The shape a successful Production status has on the public repositories
  // read on December 1, 2026 (shadcn-ui/ui, vercel/ai): the deployment's own
  // address, and the name by project where a repository holds two.
  const cases = [
    ["the app, plain, its own address", "Production", appUrl],
    ["the app, named, its own address", `Production ${EN_DASH} ${APP}`, appUrl],
    ["the stories, plain, its own address", "Production", storiesUrl],
    [
      "the stories, named, its own address",
      `Production ${EN_DASH} ${STORIES}`,
      storiesUrl,
    ],
    [
      "the app on a production domain",
      "Production",
      `https://${APP}-${TEAM}.vercel.app`,
    ],
    [
      "the stories on a production domain",
      `Production ${EN_DASH} ${STORIES}`,
      `https://${STORIES}.vercel.app`,
    ],
    ["a project not known", `Production ${EN_DASH} another`, "https://x.test"],
    ["no address at all", "Production", null],
  ] as const;

  it.each(cases)("no gate: %s", (_label, environment, url) => {
    const verdict = deploymentKind(changed(mainPreview, { environment, url }));
    expect(verdict.kind).toBe("production");
    expect(verdict.gate).toBe(false);
    expect(verdict.url).toBeNull();
  });
});

describe("which deployment: what the gate does not know fails", () => {
  const cases = [
    [
      "a Preview from a third project",
      { url: `https://another-abc123def-${TEAM}.vercel.app` },
    ],
    [
      "a Preview from a third project, named",
      {
        environment: `Preview ${EN_DASH} another`,
        url: `https://another-abc123def-${TEAM}.vercel.app`,
      },
    ],
    ["the app's address under a name not known", { environment: "staging" }],
    [
      "the app's address under another project's name",
      { environment: `Preview ${EN_DASH} ${STORIES}` },
    ],
    [
      "the stories project's address under the app's name",
      { environment: `Preview ${EN_DASH} ${APP}`, url: storiesUrl },
    ],
    [
      "a project whose name only starts like the app's",
      { url: `https://${APP}-storybook-abc123def-${TEAM}.vercel.app` },
    ],
    [
      "the app's branch alias",
      { url: `https://${APP}-git-main-${TEAM}.vercel.app` },
    ],
    [
      "a middle part that is not nine long",
      { url: `https://${APP}-demo-${TEAM}.vercel.app` },
    ],
    ["an address over http", { url: appUrl?.replace("https:", "http:") }],
    ["an address with a path", { url: `${appUrl}/m/12345678` }],
    [
      "an address whose host is someone else's",
      { url: `https://${APP}-@other.example/x-${TEAM}.vercel.app` },
    ],
    ["no address", { url: null }],
    ["a status posted by someone else", { sender: "someone-else" }],
    [
      "a Production status posted by someone else",
      { environment: "Production", sender: "someone-else" },
    ],
  ] as const;

  it.each(cases)("%s", (_label, change) => {
    const verdict = deploymentKind(changed(mainPreview, change));
    expect(verdict.kind).toBe("unrecognized");
    expect(verdict.gate).toBe(false);
    expect(verdict.url).toBeNull();
  });

  it("does not throw on an event with nothing in it", () => {
    expect(deploymentKind({}).kind).toBe("not-a-success");
    expect(deploymentKind(null).kind).toBe("not-a-success");
  });
});

// The file as the gate runs it: started by Node on an event file, it
// writes its answer where GitHub reads a step's outputs, and it exits 1 on
// what it does not know.
describe("which deployment: run as the gate runs it", () => {
  function run(event: Event) {
    const dir = mkdtempSync(join(tmpdir(), "deployment-kind-"));
    const eventPath = join(dir, "event.json");
    const outputPath = join(dir, "output");
    const summaryPath = join(dir, "summary");
    writeFileSync(eventPath, JSON.stringify(event));
    writeFileSync(outputPath, "");
    writeFileSync(summaryPath, "");
    const result = spawnSync(process.execPath, [modulePath], {
      encoding: "utf8",
      // On GitHub these three are already set, for the push that runs the
      // unit tests; the run gets its own.
      env: {
        ...process.env,
        GITHUB_EVENT_PATH: eventPath,
        GITHUB_OUTPUT: outputPath,
        GITHUB_STEP_SUMMARY: summaryPath,
      },
    });
    return {
      status: result.status,
      stdout: result.stdout,
      output: readFileSync(outputPath, "utf8"),
      summary: readFileSync(summaryPath, "utf8"),
    };
  }

  it("green: the recorded main preview gives gate=true and the address", () => {
    const result = run(mainPreview);
    expect(result.status).toBe(0);
    expect(result.output).toBe(`gate=true\nurl=${appUrl}\n`);
    expect(result.summary).toContain("The gate runs against it.");
    expect(result.summary).toContain('environment: "Preview"');
  });

  it("green, no gate: the stories project's preview gives gate=false", () => {
    const result = run(changed(mainPreview, { url: storiesUrl }));
    expect(result.status).toBe(0);
    expect(result.output).toBe("gate=false\nurl=\n");
    expect(result.summary).toContain("The gate reads the app only.");
  });

  it("green, no gate: a Production status gives gate=false", () => {
    const result = run(
      changed(mainPreview, { environment: `Production ${EN_DASH} ${APP}` }),
    );
    expect(result.status).toBe(0);
    expect(result.output).toBe("gate=false\nurl=\n");
  });

  it("red: a Preview it does not know exits 1, writes no answer, and says what it was sent", () => {
    const url = `https://another-abc123def-${TEAM}.vercel.app`;
    const result = run(changed(mainPreview, { url }));
    expect(result.status).toBe(1);
    expect(result.output).toBe("");
    expect(result.stdout).toContain("::error ");
    expect(result.stdout).toContain(JSON.stringify(url));
  });

  it("writes a value from the event as JSON, so a line break in it starts no command", () => {
    const result = run(
      changed(mainPreview, { environment: "Preview\n::notice::x" }),
    );
    expect(result.status).toBe(1);
    expect(result.stdout).not.toMatch(/^::notice::x/m);
  });

  it("does nothing when a test imports it where GitHub's variables are set", () => {
    // This file imported the module above. Had that run the command-line
    // part, the process would have tried to read an event and exit.
    expect(typeof deploymentKind).toBe("function");
  });
});

// The workflow's wiring, read as text: the old condition is gone, the guard
// gives its answer through two outputs, and every other job names the guard
// in its own needs and its own if.
describe("which deployment: the workflow waits for the answer", () => {
  const workflow = readFileSync(
    join(root, ".github/workflows/a11y.yml"),
    "utf8",
  );

  function job(id: string): string {
    const start = workflow.indexOf(`\n  ${id}:\n`);
    expect(start, `job ${id}`).toBeGreaterThan(-1);
    const rest = workflow.slice(start + 1);
    const next = /\n {2}[a-z][a-z0-9-]*:\n/.exec(rest.slice(1));
    return next ? rest.slice(0, next.index + 1) : rest;
  }

  it("no longer asks the environment's plain name", () => {
    expect(workflow).not.toContain("github.event.deployment.environment");
    expect(workflow).not.toContain("== 'Preview'");
  });

  it("has no run name, which /ci-watch would read in place of the workflow's", () => {
    expect(workflow).not.toMatch(/^run-name:/m);
  });

  it("asks first, for every status that succeeded, with no secret", () => {
    const guard = job("which-deployment");
    expect(guard).toContain(
      "if: github.event.deployment_status.state == 'success'",
    );
    expect(guard).toContain("gate: ${{ steps.kind.outputs.gate }}");
    expect(guard).toContain("url: ${{ steps.kind.outputs.url }}");
    expect(guard).toContain("id: kind");
    expect(guard).toContain("run: node tests/a11y/deployment-kind.mjs");
    expect(guard).toContain(
      "if: steps.kind.outputs.gate != 'true' && steps.kind.outputs.gate != 'false'",
    );
    expect(guard).not.toContain("secrets.");
    expect(guard).not.toContain("needs:");
  });

  it.each(["a11y-public", "on-main", "a11y-owner"])(
    "%s names the guard in its needs and its if",
    (id) => {
      const text = job(id);
      expect(text).toMatch(
        /\n {4}needs: (which-deployment|\[which-deployment, on-main\])\n/,
      );
      expect(text).toMatch(
        /\n {4}if: needs\.which-deployment\.outputs\.gate == 'true'/,
      );
      expect(text).not.toContain("always()");
      expect(text).not.toContain("cancelled()");
    },
  );

  it("keeps the owner job behind the main check as well", () => {
    expect(job("a11y-owner")).toContain(
      "if: needs.which-deployment.outputs.gate == 'true' && needs.on-main.outputs.on_main == 'true'",
    );
  });

  it.each(["a11y-public", "a11y-owner"])(
    "%s tests the address the guard checked, never the event's",
    (id) => {
      const text = job(id);
      expect(text).toContain(
        "A11Y_BASE_URL: ${{ needs.which-deployment.outputs.url }}",
      );
      expect(text).not.toContain("deployment_status.environment_url");
    },
  );

  it("keeps the password in the owner job alone", () => {
    for (const id of ["which-deployment", "a11y-public", "on-main"]) {
      expect(job(id)).not.toContain("secrets.");
    }
    expect(job("a11y-owner")).toContain("secrets.A11Y_OWNER_PASSWORD");
  });
});
