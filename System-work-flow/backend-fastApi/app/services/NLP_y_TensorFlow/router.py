from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
# 🚀 IMPORTAMOS EL SERVICIO DE IA QUE ACABAMOS DE CREAR
from .modelo import NLPAgentService 

ia_router_2 = APIRouter()

# DTOs de entrada estrictos para Pydantic
class PoliticaData(BaseModel):
    id: str
    name: str
    description: str
    
class DynamicIntentRequest(BaseModel):
    user_input: str
    available_policies: list[PoliticaData]
    
    
class ReportRequest(BaseModel):
    prompt: str
    
@ia_router_2.post("/classify-dynamic", tags=["Agente NLP Dinámico"])
async def classify_dynamic(request: DynamicIntentRequest):
    # --- PRINTS DE DEBUGGING: ENTRADA DEL ROUTER ---
    print("\n" + "="*60)
    print("🚀 ROUTER: Petición HTTP POST capturada en /classify-dynamic")
    print(f"📦 Políticas pendientes de envío al servicio: {len(request.available_policies)}")
    
    if not request.user_input.strip():
        print("⚠️ ROUTER ERROR: El prompt del usuario falló la validación inicial (vacío).")
        raise HTTPException(status_code=400, detail="El prompt no puede estar vacío.")
    
    # 🚀 DELEGACIÓN ABSOLUTA: Llamamos a la función estática del archivo aislado
    decision_json = NLPAgentService.classify_intent_with_gemini(
        user_input=request.user_input,
        available_policies=request.available_policies
    )
    
    print("✅ ROUTER SUCCESS: Despachando payload limpio hacia Angular.")
    print("="*60 + "\n")
    
    return {
        "status": "Success",
        "agent_decision": decision_json
    }
    
    
    
    
    
    
    
    
    
    
    
    
    
@ia_router_2.post("/nlp/analyze-report", tags=["Agente NLP de Reportes"])
async def analyze_report(request: ReportRequest):
    print("\n🚀 ROUTER: Usando Modelo Local para /analyze-report")
    
    if not request.prompt.strip():
        raise HTTPException(status_code=400, detail="El prompt está vacío.")
    
    # Llamamos al nuevo método que usa sklearn
    resultado = NLPAgentService.analyze_report_with_sklearn(request.prompt)
    
    print(f"✅ Predicción local: {resultado['coleccion_detectada']}")
    print(f"Resultado completo: {resultado}")
    return resultado


