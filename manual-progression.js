// V2.2 manual recommendations are distinct from actual sets.
// Proposed persistence: optional nextWeightRecommendation inside existing session exercise payload.
// Historical session schema/identity, journals, IDs and revisions remain unchanged.
export const DUMBBELL_STEP_EACH=5; // 10 lb combined, consistent with approved visual preview.
const norm=s=>String(s??'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
const finiteWeight=x=>x!==''&&x!==null&&x!==undefined&&Number.isFinite(Number(x))&&Number(x)>=0;
export function exerciseIdentity(e) {
  if(!e?.name||!e.unit) throw Error('Missing exercise name or unit');
  const legacy=`legacy:${norm(e.name)}|${e.unit}`;
  const bank=typeof e.bankId==='string'&&e.bankId.trim()&&!e.bankId.startsWith('existing:')?e.bankId:null;
  return {bank,legacy,unit:e.unit};
}
export function sameExercise(a,b) {
  const x=exerciseIdentity(a),y=exerciseIdentity(b);
  if(x.unit!==y.unit)return false;
  if(x.bank&&y.bank)return x.bank===y.bank;
  return x.legacy===y.legacy;
}
const excludedEquipment=e=>/\b(?:dumbbell|kettlebell|band|bodyweight|plate[- ]loaded|assisted)\b/.test(`${norm(e?.equipment)} ${norm(e?.name)}`);
export const canClassifyEquipment=e=>e?.unit==='lb'&&!excludedEquipment(e);
export function equipmentKind(e) {
  if(e?.unit==='lb_each') return 'dumbbell';
  if(e?.unit!=='lb')return null;
  const equipment=norm(e.equipment),name=norm(e.name);
  if(excludedEquipment(e))return null;
  if(['barbell','machine'].includes(e.progressionEquipment))return e.progressionEquipment;
  if(/\bbarbell\b/.test(`${equipment} ${name}`))return 'barbell';
  if(/\b(?:selectorized|selectorised|weight stack|pin loaded|pin-loaded)\b/.test(equipment))return 'machine';
  // Generic machines/cables can be plate-loaded or selectorized; require explicit equipment classification.
  return null;
}
export function completedWeights(e) {
  return [...new Set((e?.sets??[]).filter(s=>s.done&&finiteWeight(s.weight)).map(s=>Number(s.weight)))].sort((a,b)=>a-b);
}
export function optionsFor(e) {
  const kind=equipmentKind(e),weights=completedWeights(e);
  if(!kind||!weights.length)return null;
  return {kind,weights,baselineRequired:kind!=='machine'&&weights.length>1,increment:kind==='dumbbell'?DUMBBELL_STEP_EACH:kind==='barbell'?5:null};
}
export function makeRecommendation(e, choice, now=new Date()) {
  if(choice==null||choice.mode==='blank')return null;
  const o=optionsFor(e);
  if(!o)throw Error('Manual progression is not applicable to this exercise');
  const timestamp=new Date(now).toISOString();
  if(o.kind==='machine') {
    if(choice.mode!=='weight'||!finiteWeight(choice.weight))throw Error('Enter a valid desired machine weight or leave it blank');
    return {version:1,identity:exerciseIdentity(e),kind:o.kind,mode:'weight',weight:Number(choice.weight),baseline:null,recordedAt:timestamp};
  }
  if(!['increase','same'].includes(choice.mode))throw Error('Select increase or keep the same');
  const baseline=choice.baseline==null&&o.weights.length===1?o.weights[0]:Number(choice.baseline);
  if((o.weights.length>1&&!finiteWeight(choice.baseline))||!o.weights.includes(baseline))throw Error('Choose an actual completed-set weight as the progression baseline');
  return {version:1,identity:exerciseIdentity(e),kind:o.kind,mode:choice.mode,weight:baseline+(choice.mode==='increase'?o.increment:0),baseline,recordedAt:timestamp};
}
export function validateRecommendation(e,r) {
  if(r==null)return true;
  const rebuilt=makeRecommendation(e,{mode:r.mode,baseline:r.baseline,weight:r.weight},r.recordedAt);
  if(r.version!==1||r.kind!==rebuilt.kind||r.weight!==rebuilt.weight||r.baseline!==rebuilt.baseline||JSON.stringify(r.identity)!==JSON.stringify(rebuilt.identity))throw Error('Recommendation no longer matches completed sets or exercise');
  return true;
}
// Only the immediately previous completed occurrence is eligible. Never fill actual weights or reps automatically.
export function previousExercise(sessions,exercise,beforeSession) {
  const prior=sessions.filter(s=>s.status==='completed'&&s.id!==beforeSession?.id&&(!beforeSession?.startedAt||Date.parse(s.completedAt)<=Date.parse(beforeSession.startedAt))).sort((a,b)=>Date.parse(b.completedAt)-Date.parse(a.completedAt));
  for(const session of prior){
    const matches=(session.exercises??[]).filter(e=>sameExercise(e,exercise)&&(e.sets??[]).some(s=>s.done));
    if(matches.length>1)return {session,ambiguous:true,exercise:null,recommendation:null};
    if(matches.length===1){const e=matches[0];let recommendation=e.nextWeightRecommendation??null;
      try{validateRecommendation(e,recommendation)}catch{recommendation=null}
      return {session,ambiguous:false,exercise:e,recommendation};}
  }
  return null;
}

export function inheritEquipment(target,previous){
  if(!previous||equipmentKind(target)||!canClassifyEquipment(target)||!sameExercise(target,previous))return;
  if(['barbell','machine'].includes(previous.progressionEquipment)&&canClassifyEquipment(previous))target.progressionEquipment=previous.progressionEquipment;
}
