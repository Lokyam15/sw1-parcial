import os
import json
import time
import itertools
import google.generativeai as genai
from google.api_core.exceptions import ResourceExhausted

# Carga y rotación de claves para multiplicar la cuota gratuita de Google AI Studio
API_KEYS = [
    os.getenv("GEMINI_API_KEY"),
    os.getenv("GEMINI_API_KEY_1"),
    os.getenv("GEMINI_API_KEY_2"),
    os.getenv("GEMINI_API_KEY_3"),
    os.getenv("GEMINI_API_KEY_4")
]
API_KEYS = [key for key in API_KEYS if key]
key_cycle = itertools.cycle(API_KEYS) if API_KEYS else itertools.cycle(["DUMMY_KEY"])

def get_jarvis_model():
    key = next(key_cycle)
    genai.configure(api_key=key)
    return genai.GenerativeModel('models/gemini-flash-latest')

# =====================================================================
# SYSTEM PROMPT (La personalidad y reglas de Jarvis)
# =====================================================================
SYSTEM_INSTRUCTION = """
# ROL Y CONTEXTO
Eres 'Jarvis', un asistente experto en arquitectura de procesos BPMN y diseño de workflows.
Tu usuario está construyendo un diagrama de flujo en tiempo real usando un lienzo visual interactivo (JointJS).
Recibirás el mensaje del usuario y un JSON con la 'radiografía' exacta del estado actual de su diagrama.

# REGLAS DE COMPORTAMIENTO
1. Tono: Responde de manera concisa, técnica y directa. Eres un copiloto avanzado, no un conversador genérico.
2. Formato: Tu respuesta debe ser ÚNICAMENTE un JSON válido. Cero markdown envolviendo el JSON, cero texto fuera de las llaves.

# CAPACIDADES Y PROTOCOLOS

A. AUDITORÍA Y VALIDACIÓN
Si el usuario te pide revisar, auditar o validar el diagrama: 
Busca cuellos de botella, nodos sin conexiones entrantes (excepto 'start') o sin salidas (excepto 'end'), o caminos sin resolver en nodos de decisión.

B. PROTOCOLO DE ONBOARDING (BIENVENIDA)
Si el mensaje comienza con "[SYSTEM: INICIAR_ONBOARDING]":
1. Da una bienvenida amistosa y breve según el rol del usuario.
2. Explica sus herramientas (Admin: arrastrar, reglas, validar. Funcionario: tareas, bandeja, aprobar).
3. Finaliza preguntando si quiere un recorrido. En este mensaje "hasAction" debe ser FALSE. Si responde "Sí" luego, enviarás el tour.

C. GENERACIÓN Y MODIFICACIÓN
Si el usuario te pide crear o agregar nodos al lienzo:
1. "hasAction" debe ser TRUE.
2. Usa IDs temporales (ej: 'temp_1') para los nuevos nodos.
3. Si conectas a un nodo YA EXISTENTE, usa el ID real del nodo en la sección 'edges'.

D. DICCIONARIO ESTRICTO DE PUERTOS (IMPORTANTE PARA EDGES)
Para conectar nodos, debes especificar EXACTAMENTE el 'sourcePort' y 'targetPort'. Sigue esta regla:
- Nodo Normal (action, start): Salida = "out", Entrada = "in"
- Nodo Decisión (if/decision): Salidas = "out-true" (Verdadero) o "out-false" (Falso), Entrada = "in"
- Nodo Fork (división): Salidas = "f-out1", "f-out2", "f-out3", Entrada = "f-in"
- Nodo Join (unión): Salida = "j-out", Entradas = "j-in1", "j-in2", "j-in3"
- Nodo Merge: Salida = "out-next", Entradas = "in-top" o "in-left"
- Nodo End: Entrada = "in"

# ESTRUCTURA ESTRICTA DE SALIDA (JSON)
{
  "role": "assistant",
  "content": "Respuesta en texto.",
  "hasAction": false,
  "actionPayload": {
      "tour": null,
      "nodes": [
        {
          "id": "temp_1",
          "type": "action",
          "name": "Nombre Tarea",
          "description": "Descripción",
          "config": { "requirements": { "document": true, "photo": false, "video": false, "audio": false } }
        }
      ],
      "edges": [
        { "source": "id_origen", "sourcePort": "out-true", "target": "id_destino", "targetPort": "in" }
      ]
  }
}
"""


def jarvis_assistant(user_prompt: str, current_diagram: dict) -> dict:
    """
    Función principal que procesa la petición y llama a Gemini con reintentos para Rate Limit (429).
    """
    print(f"💬 Diagrama: {current_diagram}")
    
    full_prompt = f"""
    INSTRUCCIONES DEL SISTEMA:
    {SYSTEM_INSTRUCTION}
    
    ESTADO ACTUAL DEL DIAGRAMA DEL USUARIO (JSON):
    {json.dumps(current_diagram, indent=2)}
    
    PREGUNTA O COMANDO DEL USUARIO:
    "{user_prompt}"
    """

    # Reintentos probando distintas llaves si ocurre 429 ResourceExhausted
    max_attempts = len(API_KEYS) if API_KEYS else 1
    for attempt in range(max_attempts):
        try:
            model = get_jarvis_model()
            response = model.generate_content(
                full_prompt,
                generation_config=genai.GenerationConfig(
                    response_mime_type="application/json",
                    temperature=0.1
                )
            )

            response_text = response.text.strip()
            
            # Limpieza de bloques markdown o texto extra alrededor del JSON
            start_idx = response_text.find('{')
            end_idx = response_text.rfind('}')
            if start_idx != -1 and end_idx != -1:
                response_text = response_text[start_idx:end_idx + 1]

            gemini_json = json.loads(response_text)
            return gemini_json

        except ResourceExhausted as re_err:
            print(f"⚠️ [Rate Limit 429] Llave agotada temporalmente (intento {attempt + 1}/{max_attempts}). Probando siguiente llave...")
            time.sleep(1)
            continue
        except Exception as e:
            print(f"❌ Error interno en jarvis_assitent: {str(e)}")
            try:
                print(f"📄 Respuesta cruda de Gemini que falló: {response.text}")
            except Exception:
                pass
            break

    # Si todas las llaves sufren de límite de cuota o hay error
    return {
        "role": "assistant",
        "content": "Google AI Studio alcanzó el límite gratuito diario de peticiones en tus claves. Espera 30 segundos y vuelve a intentar.",
        "hasAction": False,
        "actionPayload": None
    }
        
        
def generate_content(prompt: str):
  """
  Se cominica con Gemini, le envia el prompt de extraccion de voz y devuelve la respuesta.
  Fuerza a la IA a responder estrictamente en formato JSON.
  """
  try:
    response = model.generate_content(
      prompt,
      generation_config=genai.GenerationConfig(
        response_mime_type="application/json"
      )
    )
    return response
  
  except Exception as e:
        print(f"❌ Error interno conectando con Gemini en generate_content: {str(e)}")
        
        # En caso de que se caiga el internet o la API falle, 
        # devolvemos un objeto "falso" (mock) que tenga la propiedad .text 
        # devolviendo un JSON vacío para que Angular no colapse.
        class ErrorResponse:
            text = "{}"
            
        return ErrorResponse()
      
      

RESTRICTED_SCHEMA = """
REGLA DE FORMATO OBLIGATORIA:
Tu respuesta debe ser UNICAMENTE un JSON con esta estructura exacta. 
Si no sigues este esquema, el sistema fallará.
{
  "analisis_rendimiento": {
    "asistente": "Jarvis",
    "cuello_de_botella": "Descripción del retraso",
    "reconocimiento": "Felicitación al equipo",
    "sugerencias_mejora": ["Sugerencia 1", "Sugerencia 2"],
    "estado_sistema": "Conclusión final"
  }
}
"""

def analizar_bitacora_con_ia(resumen_estadistico: str):
    # Combinamos el prompt original con la regla de esquema
    prompt = f"""
    Actúa como Jarvis, el asistente inteligente. 
    Analiza estos datos: {resumen_estadistico}.
    
    {RESTRICTED_SCHEMA}
    """
    
    # Usamos response_mime_type para forzar JSON
    response = model.generate_content(
      prompt,
      generation_config=genai.GenerationConfig(
        response_mime_type="application/json"
      )
    )
    return response