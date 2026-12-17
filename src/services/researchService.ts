import {api} from '../lib/api';
export interface PublicSurveyAggregate {
  id:string;question:string;weekLabel:string;totalVotes:number;options:string[];results:Record<string,number>;
  demographics:Record<string,Record<string,number>>;status:string;methodology:string;integrityVersion:number;
}
export class ResearchService{
  static async listAllPublicAggregates(){
    return (await api<{surveys:PublicSurveyAggregate[]}>('/api/v1/public/surveys')).surveys;
  }
  static async fetchSurveyAggregate(surveyId:string){
    return api<PublicSurveyAggregate>('/api/v1/public/surveys/'+encodeURIComponent(surveyId));
  }
}
