import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {join} from 'node:path';
import {loadTs} from './load-typescript.mjs';

export function reviewProgressFixture({baseline = false, count = 200, stages = 3, votesPerStage = 10} = {}) {
  let inspections = 0;
  const runs = Array.from({length: count}, (_, i) => ({submission_id: `submission-${i}`, organization_id: 'company-a', learner_id: 'learner-a', authorizer_id: 'manager-a',
    state: ['approved', 'changes_requested', 'reviewing'][i % 3], current_stage: 1,
    snapshot: Array.from({length: stages}, (_, j) => ({name: `Etapa ${j}`, required: 2, reviewers: [{id: 'manager-a', name: 'Responsable', role: 'manager'}, {id: 'manager-b', name: '', role: 'admin'}]})),
    progress: {'0': {approved: 2, changes_requested: 0}, '1': {approved: 1, changes_requested: 1}},
  }));
  const votes = runs.flatMap((run, i) => run.snapshot.flatMap((_, stage) => Array.from({length: votesPerStage}, (_, j) => {
    const vote = {id: `vote-${i}-${stage}-${j}`, stage_index: stage, user_id: j % 2 ? 'manager-a' : 'manager-b',
      decision: j % 2 ? 'approve' : 'request_changes', feedback: `Feedback ${i}-${stage}-${j} <dato ficticio & protegido>`, observed_at: '2026-11-11T12:00:00.000Z'};
    return Object.defineProperty(vote, 'submission_id', {enumerable: true, get() {inspections++; return run.submission_id;}});
  })));
  const Component = loadTs(join(baseline ? process.env.GARCILOGA_REVIEW_BASELINE_ROOT : '.', 'app/components/enterprise/project-review-progress.tsx'), {
    '../localization/server': ({children}) => children,
  }).default;
  return {runs, votes, inspections: () => inspections,
    render: overrides => renderToStaticMarkup(React.createElement(Component, {runs, votes, ...overrides}))};
}
