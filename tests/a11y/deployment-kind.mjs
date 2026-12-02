// Which deployment a deployment_status event is for (D-251). The gate in
// .github/workflows/a11y.yml runs this first, and every other job waits for
// its answer.
//
// Two Vercel projects are connected to this repository: the app and the
// stories of src/ui. Vercel's GitHub app posts a status for a deployment of
// either, and with two projects it names their environments by project
// ("Preview", a dash, the project's name), where one project alone reads
// "Preview". A condition on the plain name would skip every job, with no
// failure, the day the name changes, and would run the gate against the
// stories while it does not. So the answer comes from the address the gate
// is about to test, and anything that is not known fails the job.
//
// The answers:
// - Production, under either form of its name, on any address: no gate, as
//   it has always been. A Production status never runs the gate, so its
//   address is not tested.
// - Preview on the app's address, plain or naming the app: the gate runs,
//   against that address. This is the one path that runs it.
// - Preview on the stories project's address, plain or naming it: no gate.
//   The gate reads the app only.
// - Anything else: not recognized, and the job fails with what it was sent.
//
// A deployment's own address is the project's name, nine letters and
// digits, the team's name, and vercel.app. Every status read on this
// repository and on four public ones has that shape. A branch alias or a
// production domain has no such middle part, so neither is taken for it.
import { appendFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const TEAM = "michael-states-projects";
export const APP = "accessible-menu";
export const STORIES = "menu-ui-stories";

// Vercel's GitHub app, the one sender the gate knows.
const SENDER = "vercel[bot]";

// "Preview" or "Production", alone, or followed by a dash and a project's
// name. Vercel writes a space, an en dash, and a space; a hyphen or an em
// dash in its place is taken too, so a small difference is not a failure
// on every commit. The dashes are built from their code points, so this
// file holds neither character.
const DASHES = [
  "-",
  String.fromCodePoint(0x2013),
  String.fromCodePoint(0x2014),
];
const ENVIRONMENT = new RegExp(
  `^(Preview|Production)(?:\\s*(?:${DASHES.join("|")})\\s*(\\S+))?$`,
  "u",
);

function ownAddress(project) {
  return new RegExp(`^${project}-[a-z0-9]{9}-${TEAM}\\.vercel\\.app$`);
}

// The address as a URL when it is a bare https origin, with no path, no
// query, and no user part, and null when it is anything else.
function bareOrigin(value) {
  if (typeof value !== "string" || value === "") return null;
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.origin !== value) return null;
  return url;
}

export function deploymentKind(event) {
  const status = event?.deployment_status ?? {};
  const deployment = event?.deployment ?? {};
  const sent = {
    state: status.state ?? null,
    environment: status.environment ?? null,
    url: status.environment_url ?? null,
    creator: status.creator?.login ?? null,
  };
  const answer = (kind, gate, url, reason) => ({
    kind,
    gate,
    url,
    reason,
    sent,
  });

  if (status.state !== "success") {
    return answer(
      "not-a-success",
      false,
      null,
      "The deployment did not succeed, so there is nothing to test.",
    );
  }
  if (
    status.creator?.login !== SENDER ||
    deployment.creator?.login !== SENDER
  ) {
    return answer(
      "unrecognized",
      false,
      null,
      `The status was not posted by ${SENDER}.`,
    );
  }
  const name = ENVIRONMENT.exec(
    typeof status.environment === "string" ? status.environment : "",
  );
  if (!name) {
    return answer(
      "unrecognized",
      false,
      null,
      "The environment's name is neither Preview nor Production.",
    );
  }
  const [, word, project] = name;
  if (word === "Production") {
    return answer(
      "production",
      false,
      null,
      "A Production deployment. The gate reads the app's previews only.",
    );
  }

  const url = bareOrigin(status.environment_url);
  if (!url) {
    return answer(
      "unrecognized",
      false,
      null,
      "The address is not a bare https origin.",
    );
  }
  const named = (expected) => project === undefined || project === expected;
  if (ownAddress(APP).test(url.host) && named(APP)) {
    return answer(
      "app-preview",
      true,
      url.origin,
      "The app's preview. The gate runs against it.",
    );
  }
  if (ownAddress(STORIES).test(url.host) && named(STORIES)) {
    return answer(
      "stories-preview",
      false,
      null,
      "The stories project's preview. The gate reads the app only.",
    );
  }
  return answer(
    "unrecognized",
    false,
    null,
    "A Preview whose name and address are not the app's and not the stories project's.",
  );
}

// What the event held, one value a line, each as JSON so a value can never
// be read as a workflow command.
function describe(sent) {
  return [
    `state: ${JSON.stringify(sent.state)}`,
    `environment: ${JSON.stringify(sent.environment)}`,
    `address: ${JSON.stringify(sent.url)}`,
    `posted by: ${JSON.stringify(sent.creator)}`,
  ];
}

function main() {
  const eventPath = process.env.GITHUB_EVENT_PATH;
  if (!eventPath) {
    console.error("GITHUB_EVENT_PATH is not set. This runs in the gate.");
    process.exitCode = 1;
    return;
  }
  const verdict = deploymentKind(JSON.parse(readFileSync(eventPath, "utf8")));
  const lines = describe(verdict.sent);
  for (const line of lines) console.log(line);
  console.log(`answer: ${verdict.kind}`);

  if (verdict.kind === "unrecognized") {
    console.log(
      `::error title=The gate does not know this deployment::${verdict.reason} Nothing was tested. ${lines.join(", ")}. If a Vercel project was added or renamed, or Vercel names environments in a new way, change tests/a11y/deployment-kind.mjs and its test.`,
    );
    process.exitCode = 1;
    return;
  }

  const output = process.env.GITHUB_OUTPUT;
  if (output) {
    appendFileSync(
      output,
      `gate=${verdict.gate ? "true" : "false"}\nurl=${verdict.url ?? ""}\n`,
    );
  }
  const summary = process.env.GITHUB_STEP_SUMMARY;
  if (summary) {
    appendFileSync(
      summary,
      `${verdict.reason}\n\n${lines.map((line) => `- ${line}`).join("\n")}\n`,
    );
  }
  console.log(`::notice title=Which deployment::${verdict.reason}`);
}

// Only when Node was started on this file. A test that imports it runs on
// GitHub too, where the same variables are set for another event.
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main();
}
