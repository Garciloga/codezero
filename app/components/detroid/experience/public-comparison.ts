import {
  validComparison,
  type ComparisonView,
  type SavedComparison,
} from './comparison-projection.ts';
import type {PresentedDecision,PresentedConsequences} from '../../../../lib/detroid/comparison-presentation';

/** This projection deliberately constructs fresh objects before RSC serializes
 * the saved comparison. A validator alone does not remove non-enumerable,
 * symbol, inherited, or accidentally attached repository metadata.
 * The caller must already have authenticated and authorized both attempts. */
const copyMetrics=(metrics:Readonly<Record<string,number>>):Record<string,number>=>
  Object.fromEntries(Object.entries(metrics));

const copyDecision=(side:PresentedDecision|null):PresentedDecision|null=>
  side===null?null:{
    sequence:side.sequence,choice:side.choice,label:side.label,
    confidenceDeclared:side.confidenceDeclared,assistance:side.assistance,
  };

const copyConsequences=(side:PresentedConsequences|null):PresentedConsequences|null=>
  side===null?null:{
    immediate:copyMetrics(side.immediate),
    observedDeferred:side.observedDeferred.map(effect=>({
      observedSequence:effect.observedSequence,node:effect.node,delta:copyMetrics(effect.delta),
    })),
    cumulativeFromInitial:copyMetrics(side.cumulativeFromInitial),
    descriptiveSignals:[...side.descriptiveSignals],
  };

export function publicComparisonView(view:ComparisonView):ComparisonView{
  try{
    if(!view||typeof view!=='object')return {kind:'denied'};
    if(view.kind!=='ready'){
      const allowed=['loading','empty','error','denied','unavailable'];
      return allowed.includes(view.kind)?{kind:view.kind}:{kind:'denied'};
    }
    if(view.source!=='authorized_personal_comparison')return {kind:'denied'};
    if(!validComparison(view.comparison))return {kind:'denied'};
    const c=view.comparison;
    const comparison:SavedComparison={
      schemaVersion:1,kind:'saved_attempt_comparison_presentation',
      scenario:c.scenario,version:c.version,
      left:{id:c.left.id,revision:c.left.revision},
      right:{id:c.right.id,revision:c.right.revision},
      basis:'same_scenario_version',causalBasis:'scenario_rule_replay',
      outcomesAreSimulated:true,confidenceIsSelfReported:true,
      requiresReview:true,grantsIndependentEvidence:false,reasonTextIncluded:false,
      summary:{
        sharedNodes:c.summary.sharedNodes,leftOnlyNodes:c.summary.leftOnlyNodes,
        rightOnlyNodes:c.summary.rightOnlyNodes,
        changedChoices:c.summary.changedChoices,changedReasons:c.summary.changedReasons,
        changedAssistance:c.summary.changedAssistance,
      },
      nodes:c.nodes.map(row=>({
        node:row.node,title:row.title,presence:row.presence,
        left:copyDecision(row.left),right:copyDecision(row.right),
        differences:{
          choiceChanged:row.differences.choiceChanged,
          reasonChanged:row.differences.reasonChanged,
          confidenceDelta:row.differences.confidenceDelta,
          sequenceDelta:row.differences.sequenceDelta,
          assistanceChanged:row.differences.assistanceChanged,
        },
        consequences:{
          left:copyConsequences(row.consequences.left),
          right:copyConsequences(row.consequences.right),
        },
      })),
      metrics:c.metrics.map(row=>({
        metric:row.metric,left:row.left,right:row.right,difference:row.difference,
      })),
      assistance:{
        left:{guided:c.assistance.left.guided,independent:c.assistance.left.independent},
        right:{guided:c.assistance.right.guided,independent:c.assistance.right.independent},
      },
    };
    return validComparison(comparison)
      ?{kind:'ready',source:'authorized_personal_comparison',comparison}
      :{kind:'denied'};
  }catch{
    // Do not forward the original payload when malformed objects or hostile
    // getters throw during validation/copying.
    return {kind:'denied'};
  }
}
