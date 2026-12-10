import { http, HttpResponse } from "msw";

import type { Schemas } from "@/lib/api/client";

import { db } from "../db";
import {
  businessRule,
  newId,
  noContent,
  notFound,
  nowIso,
  readJson,
  sessionUser,
  unauthorized,
  Validator,
} from "../http";
import type { StoredSequence } from "../types";
import { ownedProject } from "./projects";

/*
 * Sequences of scenarios: steps that each serve a scenario (or the project as it is) for a while,
 * one after the other, once or over and over. A running sequence decides which scenario is active;
 * where it is comes from the time it started, so nothing ticks in the background.
 */

const PATH = "/api/projects/:projectId/scenario-sequences";
const MAX_SEQUENCES = 10;
const MAX_STEPS = 20;
const MIN_SECONDS = 5;
const MAX_SECONDS = 86_400;
const NAME_MAX = 80;

type SequenceRequest = Schemas["ScenarioSequenceRequest"];

function projectOf(projectId: string | readonly string[] | undefined) {
  const user = sessionUser();
  if (!user) return unauthorized();
  return ownedProject(user, projectId) ?? notFound("Project");
}

const ofProject = (projectId: string) =>
  db.state.sequences.filter((sequence) => sequence.projectId === projectId);

/** Where a running sequence is now, or null once a sequence that does not loop has ended. */
function positionOf(sequence: StoredSequence) {
  if (!sequence.running || !sequence.startedAt) return null;
  const total = sequence.steps.reduce((sum, step) => sum + step.seconds, 0);
  if (total <= 0) return null;
  const elapsed = Math.max(0, (Date.now() - Date.parse(sequence.startedAt)) / 1000);
  if (!sequence.loop && elapsed >= total) return null;
  const round = Math.floor(elapsed / total);
  let left = elapsed % total;
  for (const [index, step] of sequence.steps.entries()) {
    if (left < step.seconds) {
      return { step: index, remainingSeconds: Math.ceil(step.seconds - left), round: round + 1 };
    }
    left -= step.seconds;
  }
  return null;
}

function setActive(projectId: string, scenarioId: string | null) {
  for (const scenario of db.state.scenarios) {
    if (scenario.projectId === projectId) scenario.active = scenario.id === scenarioId;
  }
}

/**
 * Brings the project's active scenario in line with its running sequence: the scenario of the
 * current step, or none for a step without one. A sequence that has ended stops and leaves none.
 */
export function syncSequences(projectId: string) {
  const running = ofProject(projectId).find((sequence) => sequence.running);
  if (!running) return;
  const position = positionOf(running);
  if (!position) {
    Object.assign(running, { running: false, startedAt: null });
    setActive(projectId, null);
  } else {
    const step = running.steps[position.step];
    const exists = db.state.scenarios.some((scenario) => scenario.id === step?.scenarioId);
    setActive(projectId, exists ? (step?.scenarioId ?? null) : null);
  }
  db.commit();
}

/** Stops the project's running sequence, as switching a scenario by hand does. */
export function stopSequences(projectId: string) {
  for (const sequence of ofProject(projectId)) {
    if (sequence.running) Object.assign(sequence, { running: false, startedAt: null });
  }
}

function toResponse(stored: StoredSequence) {
  const { projectId: _p, ...sequence } = stored;
  return { ...sequence, current: positionOf(stored) };
}

function partsOf(projectId: string, body: Partial<SequenceRequest>) {
  const steps = Array.isArray(body.steps) ? body.steps : [];
  const scenarios = new Set(
    db.state.scenarios.filter((s) => s.projectId === projectId).map((s) => s.id),
  );
  const invalid = new Validator()
    .required("name", body.name)
    .maxLength("name", body.name, NAME_MAX)
    .check(
      "steps",
      steps.length >= 1 && steps.length <= MAX_STEPS,
      `must have between 1 and ${MAX_STEPS} steps`,
    )
    .check(
      "steps",
      steps.every(
        (step) =>
          Number.isInteger(step.seconds) &&
          step.seconds >= MIN_SECONDS &&
          step.seconds <= MAX_SECONDS,
      ),
      `each step lasts between ${MIN_SECONDS} and ${MAX_SECONDS} seconds`,
    )
    .check(
      "steps",
      steps.every((step) => step.scenarioId === null || scenarios.has(step.scenarioId)),
      "unknown scenario",
    )
    .response();
  if (invalid) return invalid;
  return {
    name: (body.name ?? "").trim(),
    steps: steps.map((step) => ({ scenarioId: step.scenarioId, seconds: step.seconds })),
    loop: body.loop ?? false,
  };
}

function sequenceOf(params: Record<string, string | readonly string[] | undefined>) {
  const project = projectOf(params.projectId);
  if (project instanceof Response) return project;
  const sequence = ofProject(project.id).find((candidate) => candidate.id === params.id);
  return sequence ? { project, sequence } : notFound("Sequence");
}

export const sequenceHandlers = [
  http.get(PATH, ({ params }) => {
    const project = projectOf(params.projectId);
    if (project instanceof Response) return project;
    syncSequences(project.id);
    return HttpResponse.json(
      ofProject(project.id)
        .toSorted((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
        .map(toResponse),
    );
  }),

  http.post(PATH, async ({ params, request }) => {
    const project = projectOf(params.projectId);
    if (project instanceof Response) return project;
    const body = await readJson<Partial<SequenceRequest>>(request);
    if (body instanceof Response) return body;
    if (ofProject(project.id).length >= MAX_SEQUENCES) {
      return businessRule(`a project keeps at most ${MAX_SEQUENCES} sequences`);
    }
    const parts = partsOf(project.id, body);
    if (parts instanceof Response) return parts;
    const sequence: StoredSequence = {
      id: newId(),
      projectId: project.id,
      ...parts,
      running: false,
      startedAt: null,
      createdAt: nowIso(),
    };
    db.state.sequences.push(sequence);
    db.commit();
    return HttpResponse.json(toResponse(sequence), { status: 201 });
  }),

  // Stops whichever sequence runs; the project goes back to no scenario.
  http.post(`${PATH}/stop`, ({ params }) => {
    const project = projectOf(params.projectId);
    if (project instanceof Response) return project;
    stopSequences(project.id);
    setActive(project.id, null);
    db.commit();
    return noContent();
  }),

  http.put(`${PATH}/:id`, async ({ params, request }) => {
    const found = sequenceOf(params);
    if (found instanceof Response) return found;
    const body = await readJson<Partial<SequenceRequest>>(request);
    if (body instanceof Response) return body;
    const parts = partsOf(found.project.id, body);
    if (parts instanceof Response) return parts;
    Object.assign(found.sequence, parts);
    syncSequences(found.project.id);
    db.commit();
    return HttpResponse.json(toResponse(found.sequence));
  }),

  http.delete(`${PATH}/:id`, ({ params }) => {
    const found = sequenceOf(params);
    if (found instanceof Response) return found;
    if (found.sequence.running) setActive(found.project.id, null);
    db.state.sequences = db.state.sequences.filter((other) => other.id !== found.sequence.id);
    db.commit();
    return noContent();
  }),

  http.post(`${PATH}/:id/start`, ({ params }) => {
    const found = sequenceOf(params);
    if (found instanceof Response) return found;
    stopSequences(found.project.id);
    Object.assign(found.sequence, { running: true, startedAt: nowIso() });
    syncSequences(found.project.id);
    return HttpResponse.json(toResponse(found.sequence));
  }),
];
