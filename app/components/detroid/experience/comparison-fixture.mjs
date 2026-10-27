/** Synthetic test-only fixture for the REDACTED Frente 1 DTO.
 * No real user, organization, saved attempt or private justification. */
export function comparisonFixture() {
  const consequences = () => ({
    immediate:{engagement:2},observedDeferred:[],
    cumulativeFromInitial:{engagement:2},descriptiveSignals:[],
  });
  const side = (choice,seq=1) => ({
    sequence:seq,choice,label:choice.toUpperCase(),confidenceDeclared:70,
    assistance:'independent',
  });
  return {
    schemaVersion:1,kind:'saved_attempt_comparison_presentation',
    scenario:'case_one',version:1,
    left:{id:'attempt_a',revision:3},right:{id:'attempt_b',revision:8},
    basis:'same_scenario_version',causalBasis:'scenario_rule_replay',
    outcomesAreSimulated:true,confidenceIsSelfReported:true,requiresReview:true,
    grantsIndependentEvidence:false,reasonTextIncluded:false,
    summary:{sharedNodes:1,leftOnlyNodes:0,rightOnlyNodes:0,changedChoices:1,
      changedReasons:1,changedAssistance:0},
    nodes:[{node:'step_one',title:'Observed step',presence:'both',
      left:side('a'),right:side('b'),
      differences:{choiceChanged:true,reasonChanged:true,
        confidenceDelta:0,sequenceDelta:0,assistanceChanged:false},
      consequences:{left:consequences(),right:consequences()}}],
    metrics:[{metric:'engagement',left:10,right:12,difference:2}],
    assistance:{left:{guided:0,independent:1},right:{guided:0,independent:1}},
  };
}
