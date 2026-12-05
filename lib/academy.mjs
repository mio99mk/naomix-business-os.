export const revision = 2;
export const intervals = [1,3,7,14,30];
export function thresholdValid(value) {
  return Number.isInteger(value) && value >= 1 && value <= 100;
}
export function assess(answers, threshold, priorStreak = 0) {
  if (!Array.isArray(answers) || answers.length!==3 || !answers.every(a=>Number.isInteger(a)&&a>=0&&a<=2) || !thresholdValid(threshold)) throw new RangeError('Invalid assessment');
  const missed = answers.flatMap((answer,index)=>answer===0?[]:[index]);
  const score = Math.round(100*(answers.length-missed.length)/answers.length);
  const streak = score >= threshold ? priorStreak + 1 : 0;
  return {score, missed, streak, days: intervals[Math.min(Math.max(0, streak - 1), intervals.length - 1)]};
}
export function recommend(lessons, attempts, now=Date.now()) {
  const byId=new Map(attempts.map(a=>[a.lesson_id,a]));
  const due=attempts.filter(a=>Date.parse(a.due_at)<=now).sort((a,b)=>Date.parse(a.due_at)-Date.parse(b.due_at));
  if(due.length) return lessons.find(l=>l.id===due[0].lesson_id);
  const needsReview=lessons.find(l=>byId.has(l.id)&&byId.get(l.id).score<byId.get(l.id).threshold);
  if(needsReview) return needsReview;
  for(const level of ['Beginner','Intermediate','Advanced']){
    const next=lessons.find(l=>l.level===level&&!byId.has(l.id)); if(next)return next;
  }
}
