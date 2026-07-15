import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, of } from 'rxjs';
// 1. Importamos el environment
import { environment } from '../../../../../environments/environment';


export interface PoliticaSimplificada {
  id: string;
  name: string;
  description: string;
}

export interface DynamicIntentRequest {
  user_input: string;
  available_policies: PoliticaSimplificada[];
}

export interface AgentDecision {
  id: string;
  policy_name: string;
  confidence_score: number;
  justification: string;
}

export interface ApiResponseAI {
  status: string;
  agent_decision: AgentDecision;
}

@Injectable({
    providedIn: 'root'
})
export class AgenteService {

    constructor(private http: HttpClient) { }
    private iaApiUrl = `${environment.iaApiUrl}/v1`;



    classifyDynamicIntent(userInput: string, policies: PoliticaSimplificada[]): Observable<ApiResponseAI> {
    const payload: DynamicIntentRequest = {
      user_input: userInput,
      available_policies: policies
    };

    const headers = new HttpHeaders({
      'Content-Type': 'application/json'
    });

    // Apuntamos al endpoint que acabas de definir en tu decorador @ia_router_2
    return this.http.post<ApiResponseAI>(`${this.iaApiUrl}/classify-dynamic`, payload, { headers });
  }
}