/** Next local 08:00/19:00 boundary, including time-zone/DST transitions. */
export function timeUntilAppearanceBoundary(now=new Date()) {
  const next=new Date(now.getTime());
  if(now.getHours()<8)next.setHours(8,0,0,0);
  else if(now.getHours()<19)next.setHours(19,0,0,0);
  else {next.setDate(next.getDate()+1);next.setHours(8,0,0,0);}
  return Math.max(1,Math.min(2147483647,next.getTime()-now.getTime()+50));
}
