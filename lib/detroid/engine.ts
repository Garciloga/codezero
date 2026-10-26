/** Pure, deterministic campaign engine. Call only after server authorization.
 * Persist commands transactionally; never accept client-computed state/scores.
 */
export type Metrics = Record<string, number>;
export type Effect = { at: string; delta: Metrics };
export type Choice = { id: string; label: string; next: string; delta: Metrics; later?: Effect[] };
export type Scene = { id: string; title: string; terminal?: boolean; choices: Choice[] };
export type Scenario = { id: string; version: number; start: string; initial: Metrics; nodes: Scene[] };
export type Command = { requestId: string; node: string; choice: string; reason: string; confidence: number; assistance: 'independent'|'guided' };
export type Event = Command & { sequence: number; before: Metrics; after: Metrics; triggered: string[] };
export type State = { scenario: string; version: number; node: string; metrics: Metrics; events: Event[]; pending: (Effect & { cause: number; key: string })[]; finished: boolean };
function fail(message: string): never { throw new Error(message); }
const id = (v: unknown): v is string => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(v);
function metricMap(value: Metrics, keys?: Set<string>) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail('INVALID_METRICS');
  if (Object.keys(value).length>64) fail('INVALID_METRICS');
  for (const [key, number] of Object.entries(value)) {
    if (!id(key) || ['__proto__','constructor','prototype'].includes(key) || !Number.isFinite(number) || (keys && !keys.has(key))) fail('INVALID_METRICS');
  }
}
export function validateScenario(s: Scenario): void {
  if (!s || !id(s.id) || !Number.isSafeInteger(s.version) || s.version < 1 || !Array.isArray(s.nodes) || !s.nodes.length || s.nodes.length > 5000) fail('INVALID_SCENARIO');
  metricMap(s.initial); const keys = new Set(Object.keys(s.initial));
  if (s.nodes.some(n=>!n || typeof n!=='object')) fail('INVALID_NODE');
  const nodes = new Map(s.nodes.map(n => [n.id,n]));
  if (nodes.size !== s.nodes.length || !nodes.has(s.start)) fail('INVALID_NODES');
  let complexity=0;
  for (const n of s.nodes) {
    if (!id(n.id) || typeof n.title!=='string' || !n.title.trim() || n.title.length>16000 || !Array.isArray(n.choices) || n.choices.length>32 || n.choices.some(c=>!c) || new Set(n.choices.map(c=>c.id)).size !== n.choices.length) fail('INVALID_NODE');
    if (n.terminal ? n.choices.length !== 0 : n.choices.length === 0) fail('INVALID_TERMINAL');
    for (const c of n.choices) {
      if (!id(c.id) || typeof c.label!=='string' || !c.label.trim() || c.label.length>4000 || !nodes.has(c.next)) fail('INVALID_CHOICE');
      metricMap(c.delta,keys);
      if (c.later!==undefined && (!Array.isArray(c.later)||c.later.length>32)) fail('INVALID_EFFECT');
      for (const effect of c.later ?? []) { if (!effect || !nodes.has(effect.at)) fail('INVALID_EFFECT'); metricMap(effect.delta,keys); }
      complexity+=1+(c.later?.length??0);
      if(complexity>100000)fail('SCENARIO_COMPLEXITY_LIMIT');
    }
  }
  // Require a DAG: recovery is another node, never a scoring loop.
  const visiting = new Set<string>(), visited = new Set<string>();
  // Iterative DFS also accepts a legal 5,000-node chain without stack overflow.
  const stack:{key:string;exit:boolean}[]=[{key:s.start,exit:false}];
  while(stack.length){
    const {key,exit}=stack.pop()!;
    if(exit){visiting.delete(key);visited.add(key);continue;}
    if(visiting.has(key))fail('SCENARIO_CYCLE');if(visited.has(key))continue;
    visiting.add(key);stack.push({key,exit:true});
    for(const c of nodes.get(key)!.choices)stack.push({key:c.next,exit:false});
  }
  if (visited.size !== nodes.size) fail('UNREACHABLE_NODE');
}
function initial(s: Scenario): State {
  return {scenario:s.id,version:s.version,node:s.start,metrics:{...s.initial},events:[],pending:[],finished:!!s.nodes.find(n=>n.id===s.start)!.terminal};
}
function apply(s: Scenario, state: State, input: Command): State {
  if (!input || !id(input.requestId) || typeof input.reason !== 'string' || input.reason.trim().length < 10 || input.reason.length > 4000 || !Number.isInteger(input.confidence) || input.confidence < 0 || input.confidence > 100 || !['independent','guided'].includes(input.assistance)) fail('INVALID_COMMAND');
  const existing = state.events.find(e=>e.requestId===input.requestId);
  if (existing) {
    if (['node','choice','reason','confidence','assistance'].some(k=>existing[k as keyof Command]!==input[k as keyof Command])) fail('IDEMPOTENCY_CONFLICT');
    return state;
  }
  if (state.finished || input.node !== state.node) fail('STALE_DECISION');
  const choice = s.nodes.find(n=>n.id===state.node)!.choices.find(c=>c.id===input.choice);
  if (!choice) fail('INVALID_TRANSITION');
  const metrics = {...state.metrics};
  const add = (delta: Metrics) => { for (const [k,v] of Object.entries(delta)) { const next = metrics[k]+v; if (!Number.isFinite(next)) fail('METRIC_OVERFLOW'); metrics[k]=next; } };
  add(choice.delta); const sequence = state.events.length+1;
  const pending = [...state.pending, ...(choice.later??[]).map((e,i)=>({...e,delta:{...e.delta},cause:sequence,key:sequence+'-'+i}))];
  const triggered = pending.filter(e=>e.at===choice.next); for (const e of triggered) add(e.delta);
  const event: Event = {requestId:input.requestId,node:input.node,choice:input.choice,reason:input.reason,confidence:input.confidence,assistance:input.assistance,sequence,before:{...state.metrics},after:{...metrics},triggered:triggered.map(e=>e.key)};
  return {...state,node:choice.next,metrics,events:[...state.events,event],pending:pending.filter(e=>e.at!==choice.next),finished:!!s.nodes.find(n=>n.id===choice.next)!.terminal};
}
/** Rebuild from commands, ignoring any stored derived scores or node state. */
export function replay(s: Scenario, commands: Command[]): State {
  validateScenario(s); if (!Array.isArray(commands)) fail('INVALID_COMMANDS'); if (commands.length > s.nodes.length) fail('TOO_MANY_COMMANDS');
  return commands.reduce((state,c)=>apply(s,state,c),initial(s));
}
export function decide(s: Scenario, commands: Command[], command: Command): State {
  const state = replay(s,commands); return apply(s,state,command);
}
export function companyName(value: unknown): string {
  if (typeof value !== 'string') fail('INVALID_COMPANY_NAME');
  const name = (value as string).trim().normalize('NFC');
  if (!name || [...name].length > 80 || /[\p{Cc}\p{Cf}<>]/u.test(name)) fail('INVALID_COMPANY_NAME');
  return name;
}
/** Safe view for an active attempt: no future nodes, deltas or pending effects. */
export function learnerView(s: Scenario, commands: Command[]) {
  const state = replay(s,commands), node = s.nodes.find(n=>n.id===state.node)!;
  return {scenario:s.id,version:s.version,node:node.id,title:node.title,finished:state.finished,metrics:{...state.metrics},decisions:state.events.length,choices:node.choices.map(c=>({id:c.id,label:c.label}))};
}
