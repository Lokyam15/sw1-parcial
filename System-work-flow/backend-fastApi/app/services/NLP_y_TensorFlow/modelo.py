import os
import json
import google.generativeai as genai
from fastapi import HTTPException
import joblib
import itertools


API_KEYS = [
    os.getenv("GEMINI_API_KEY_1"),
    os.getenv("GEMINI_API_KEY_2"),
    os.getenv("GEMINI_API_KEY_3"),
    os.getenv("GEMINI_API_KEY_4")
]
API_KEYS = [key for key in API_KEYS if key] # Filtra Nones/vacíos

print(f"DEBUG: Se cargaron {len(API_KEYS)} claves API.")

if not API_KEYS:
    print("⚠️ ¡ERROR CRÍTICO! No hay ninguna API Key cargada.")
    # Evitamos el error de StopIteration asignando una lista con un valor dummy o manejándolo
    key_cycle = itertools.cycle(["DUMMY_KEY"]) 
else:
    key_cycle = itertools.cycle(API_KEYS)

def get_next_model():
    if not API_KEYS:
        return None # O maneja el error de otra forma
    key = next(key_cycle)
    genai.configure(api_key=key)
    return genai.GenerativeModel('models/gemini-flash-latest')
# Instancia inicial
CURRENT_MODEL = get_next_model()












MODEL_PATH = os.path.join(os.path.dirname(__file__), 'modelo_nlp_sklearn.pkl')

if os.path.exists(MODEL_PATH):
    modelo_sklearn = joblib.load(MODEL_PATH)
    print("✅ Modelo de IA Local cargado correctamente.")
else:
    modelo_sklearn = None
    print("⚠️ ADVERTENCIA: No se encontró el archivo del modelo local.")
    
    
    
    
    

class NLPAgentService:
    """
    Servicio encargado de interactuar con el LLM (Gemini) para resolver
    la clasificación semántica de requerimientos del estudiante.
    """
    
    @staticmethod
    def classify_intent_with_gemini(user_input: str, available_policies: list) -> dict:
        global CURRENT_MODEL
        
        if CURRENT_MODEL is None:
            raise HTTPException(
                status_code=500, 
                detail="Error de configuración: No hay modelos de Gemini disponibles (API Keys agotadas o no configuradas)."
            )

        # --- PRINTS DE DEBUGGING: ENTRADA AL SERVICIO ---
        print("\n" + "=================== INICIO SERVICIO IA ===================")
        print(f"📥 Prompt a procesar: '{user_input}'")
        
        # Construimos el catálogo serializando los esquemas Pydantic
        politicas_contexto = ""
        if available_policies:
            for idx, p in enumerate(available_policies):
                politicas_contexto += f"[{idx}] {p.model_dump_json()}\n"
        else:
            politicas_contexto = "No hay políticas disponibles.\n"

        print("📝 Catálogo formateado para el contexto de la IA:")
        print(politicas_contexto)

        # Diseño del prompt maestro adaptativo
        prompt = f"""
        Actúas como el Agente Inteligente de Ventanilla Autónoma.
        Tu tarea es analizar la solicitud en lenguaje natural del cliente y emparejarla con UNA de las políticas del catálogo dinámico provisto abajo.

        ---
        CATÁLOGO DE POLÍTICAS DISPONIBLES:
        {politicas_contexto}
        ---

        Solicitud del usuario: "{user_input}"

        Reglas de negocio estrictas para tu salida:
        - Si la solicitud se alinea con alguna política del catálogo, selecciona su id y nombre exacto.
        - Si la solicitud NO TIENE NADA QUE VER con ninguna política del catálogo, debes responder con "DESCONOCIDO" en el campo 'policy_name' y 'id'.

        Debes responder exclusivamente en formato JSON válido (sin bloques de código markdown), con esta estructura:
        {{
            "id": "ID exacto de la política seleccionada o 'DESCONOCIDO'",
            "policy_name": "Nombre exacto de la política seleccionada o 'DESCONOCIDO'",
            "confidence_score": 0.95,
            "justification": "Breve explicación de la elección o del porqué no se encontró ninguna coincidencia"
        }}
        """

        try:
            # Consumo estructurado reutilizando el modelo configurado globalmente
            response = CURRENT_MODEL.generate_content(
                prompt, 
                generation_config={"response_mime_type": "application/json"}
            )
            
            print("🤖 Inferencia cruda de Gemini recuperada con éxito.")
            decision_json = json.loads(response.text)
            
            print("✅ JSON del Agente procesado sin anomalías.")
            print(f"📊 Decisión final del Agente: {decision_json}")
            print("==================== FIN SERVICIO IA ====================\n")
            return decision_json

        except Exception as e:
            # Lógica de rotación dinámica de API Keys
            if "429" in str(e):
                print("⚠️ Cuota agotada en Ventanilla Inteligente. Rotando clave de API...")
                CURRENT_MODEL = get_next_model()
                
                if CURRENT_MODEL is not None:
                    print("🔄 Reintentando con nueva clave de API...")
                    # Reintento único con la nueva clave
                    response = CURRENT_MODEL.generate_content(
                        prompt, 
                        generation_config={"response_mime_type": "application/json"}
                    )
                    decision_json = json.loads(response.text)
                    print("✅ JSON procesado exitosamente tras rotación de clave.")
                    return decision_json
                else:
                    raise HTTPException(
                        status_code=500, 
                        detail="Todas las cuotas de API Keys están agotadas."
                    )
            else:
                print(f"❌ ERROR CRÍTICO EN SERVICIO IA: {str(e)}")
                print("============= FIN SERVICIO IA CON ERRORES =============\n")
                raise HTTPException(
                    status_code=500, 
                    detail=f"Error en el procesamiento del Agente NLP: {str(e)}"
                )
            
            
            
            
            
            
            
            
            
            
    
            
            
    @staticmethod
    def analyze_report_with_sklearn(user_input: str) -> dict:
        global CURRENT_MODEL
        
        if modelo_sklearn is None:
            raise HTTPException(status_code=500, detail="Modelo local no disponible.")

        # 1. Inferencia Local (Rápida)
        probs = modelo_sklearn.predict_proba([user_input])[0]
        
        print(f"Prediccion del modelo local: {probs}")
        clases = modelo_sklearn.classes_
        idx = probs.argmax()
        
        pred_sklearn = clases[idx]
        conf_sklearn = float(probs[idx])
        
        formato, coleccion_completa = pred_sklearn.split(":")
        colecciones = coleccion_completa.split("_")

        # 2. Extracción de filtros básicos (Reglas locales)
        criterios = NLPAgentService.extraer_filtros_por_reglas(user_input)
        
        print(f"DEBUG: conf_sklearn es {conf_sklearn}")
        
        # 3. Mejora con Gemini (Solo si la confianza es baja)
        if conf_sklearn < 0.0:
            
            print("DEBUG: Entrando al bloque de Gemini...")
            # Definimos el prompt aquí, donde user_input es accesible
            prompt = f"""
                Actúa como un extractor de metadatos experto para MongoDB.
                Tu objetivo es analizar la solicitud del usuario y devolver UNICAMENTE un objeto JSON válido.

                SOLICITUD: "{user_input}"

                REGLAS ESTRICTAS:
                1. Extrae entidades de filtrado en el objeto 'criterios'.
                2. Identifica cuál es la colección principal de la base de datos a la que hace referencia el usuario (ej: "documents", "departaments", "ephemeral_profiles", "policy", "roles",  "instances", "bitacora", "users") y colócala en el campo 'coleccion_correctada'.
                3. Si detectas que la solicitud implica cruzar datos, incluye la clave 'joins_extra'.
                4. Para documentos su campo estado esta asi: status : "ACTIVE"
                5. Todos los campos de las colecciones estan en ingles como (ej: "profileId", "name")
                6. En la tabla instancias el estado esta asi: status:"WAITING_FOR_HUMAN" con los posibles estados ("COMPLETED","WAITING_FOR_HUMAN")
                7. En la coleccion politica es estado esta asi: status : true
                FORMATO DE SALIDA ESPERADO:
                {{
                    "criterios": {{
                        "nombre_campo": "valor_detectado"
                    }},
                    "coleccion_correcta": "nombre_de_la_coleccion",
                    "joins_extra": []
                }}
                """
            
            try:
                print("🧠 Gemini analizando criterios...")
                
                if CURRENT_MODEL is None:
                    print("❌ ERROR: CURRENT_MODEL es None, no se puede llamar a Gemini.")
                else:
                    response = CURRENT_MODEL.generate_content(prompt)
                    
                    print(f"Prediccion de Gemini: {response}")
                    data_gemini = json.loads(response.text)
                    
                    # Enriquecemos:
                    criterios.update(data_gemini.get("criterios", {}))
                    
                    # Si Gemini detectó joins, los añadimos a la lista actual
                    for extra in data_gemini.get("joins_extra", []):
                        if extra not in colecciones:
                            colecciones.append(extra)
                            
                    
                    if "coleccion_correcta" in data_gemini:
                        colecciones[0] = data_gemini["coleccion_correcta"]
                        
            except Exception as e:
                # Si es error 429, rotamos la clave automáticamente
                if "429" in str(e):
                    print("⚠️ Cuota agotada. Rotando clave de API...")
                    CURRENT_MODEL = get_next_model()
                    # Reintento único con la nueva clave
                    response = CURRENT_MODEL.generate_content(prompt)
                    criterios_gemini = json.loads(response.text)
                    criterios.update(criterios_gemini)
                else:
                    print(f"⚠️ Error al llamar a Gemini: {e}")
                    # No lanzamos error para permitir que el sistema funcione con lo local

        # 4. Retorno unificado
        return {
            "coleccion_detectada": colecciones[0],
            "coleccion_principal": colecciones[0],
            "colecciones_involucradas": colecciones,
            "joins": NLPAgentService._generar_joins(colecciones),
            "criterios": criterios,
            "formatoSalida": formato,
            "intencionDetectada": conf_sklearn
        }

    @staticmethod
    def extraer_filtros_por_reglas(texto: str) -> dict:
        texto = texto.lower()
        filtros = {}
        
        # Mapeo de estados
        if "rechazado" in texto: filtros["status"] = "RECHAZADO"
        elif "completado" in texto: filtros["status"] = "COMPLETED"
        elif "pendiente" in texto: filtros["status"] = "WAITING_FOR_HUMAN"
        
        # Mapeo de archivos (ejemplo)
        if "pdf" in texto: filtros["fileType"] = "pdf"
        elif "docx" in texto: filtros["fileType"] = "docx"
        elif "pptx" in texto: filtros["fileType"] = "pptx"
        
        return filtros
    
    
    
    @staticmethod
    def _generar_joins(colecciones: list) -> list:
        """
        Genera la lógica de joins basada en las colecciones detectadas.
        Aquí defines qué colecciones se deben unir con cuál.
        """
        joins = []
        # Ejemplo: Si se detecta 'bitacora', siempre se une con 'users'
        if "bitacora" in colecciones:
            joins.append({"from": "users", "localField": "userId", "foreignField": "_id", "as": "usuario"})
        
        # Ejemplo: Si se detecta 'tramites', unir con 'departamentos'
        if "tramites" in colecciones:
            joins.append({"from": "departamentos", "localField": "deptId", "foreignField": "_id", "as": "departamento"})
            
        return joins