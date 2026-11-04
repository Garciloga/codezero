export type DevelopmentPanel={
 viewerId:string;
 meetings:{id:string;employee_id:string;manager_id:string;starts_at:string;status:string;meeting_url:string;agenda:string;revision:number}[]|null;
 meetingCandidates:{id:string;name:string}[];
 mentorPairs:{id:string;label:string}[]|null;
 sessions:{id:string;pair_id:string;scheduled_at:string;state:string;agenda:string;revision:number}[]|null;
 planPeople:{id:string;name:string}[]|null;
 activities:{id:number;title:string}[]|null;
 plans:{id:string;name:string;due_date:string;state:string}[]|null;
 today:string;
};
