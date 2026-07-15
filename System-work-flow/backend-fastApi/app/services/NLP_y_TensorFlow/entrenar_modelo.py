import json
import joblib
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.naive_bayes import MultinomialNB
from sklearn.pipeline import make_pipeline

def entrenar():
    try:
        with open('dataset_reportes.json', 'r', encoding='utf-8') as f:
            data = json.load(f)
        
        lista_objetos = data.get('dataset', [])
        datos_limpios = []

        # Limpieza: Aseguramos que el objeto tenga 'texto' y una colección válida
        for obj in lista_objetos:
            colecciones = obj.get('target_collections') or obj.get('target_collection')
            if 'texto' in obj and colecciones:
                datos_limpios.append(obj)
            else:
                print(f"⚠️ Saltando objeto incompleto: {obj.get('texto', 'Sin texto')}")

        textos = [d['texto'] for d in datos_limpios]
        
        # PROCESAMIENTO ACTUALIZADO: Creamos etiquetas compuestas FORMATO:COLECCION
        target = []
        for d in datos_limpios:
            # Extraer colección
            cols = d.get('target_collections') or d.get('target_collection')
            col_str = "_".join(sorted([str(c) for c in cols])) if isinstance(cols, list) else str(cols)
            
            # Extraer formato (por defecto PANTALLA)
            formato = d.get('formato')
            if not formato:
                print(f"⚠️ ¡Atención! El objeto '{d.get('texto')[:30]}...' no tiene formato. Asumiendo PANTALLA.")
                formato = "PANTALLA"
            
            # Etiqueta única para el modelo: "EXCEL:bitacora"
            etiqueta_compuesta = f"{formato}:{col_str}"
            target.append(etiqueta_compuesta)

        # Entrenar pipeline con Tfidf y Naive Bayes
        model = make_pipeline(TfidfVectorizer(), MultinomialNB())
        model.fit(textos, target)
        
        # Guardar modelo
        joblib.dump(model, 'modelo_nlp_sklearn.pkl')
        print(f"✅ ¡Éxito! Modelo entrenado con {len(textos)} ejemplos.")
        print(f"🧠 Etiquetas aprendidas: {len(set(target))} combinaciones únicas.")

    except Exception as e:
        print(f"❌ Error fatal durante el entrenamiento: {e}")

if __name__ == "__main__":
    entrenar()