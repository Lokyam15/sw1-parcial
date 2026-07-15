package backend_sprint.backend_sprint.modules.Inteligencia_y_Comunicacion.service;

import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.stereotype.Service;
import backend_sprint.backend_sprint.modules.Motor.model.EphemeralProfile;
import backend_sprint.backend_sprint.modules.Motor.repository.EphemeralProfileRepository;

import java.util.*;

@Service
public class ReporteDinamicoService {

    private final MongoTemplate mongoTemplate;
    private final EphemeralProfileRepository profileRepo;
    private final JarvisNlpClientService nlpClient;

    public ReporteDinamicoService(MongoTemplate mongoTemplate, EphemeralProfileRepository profileRepo, JarvisNlpClientService nlpClient) {
        this.mongoTemplate = mongoTemplate;
        this.profileRepo = profileRepo;
        this.nlpClient = nlpClient;
    }

    @SuppressWarnings("unchecked")
    public Map<String, Object> procesarYGenerarReporte(String promptUsuario) {
        // 1. Consultar a FastAPI
        Map<String, Object> nlpResponse = nlpClient.traducirPromptConIA(promptUsuario);
        
        String formatoSalida = (String) nlpResponse.get("formatoSalida");
        Map<String, Object> criterios = (Map<String, Object>) nlpResponse.get("criterios");
        
        // 2. Construir Query
        Query query = new Query();
        List<Criteria> expressions = new ArrayList<>();

        if (criterios != null && !criterios.isEmpty()) {
            criterios.forEach((clave, valor) -> {
                String valorStr = String.valueOf(valor);
                
                if ("status".equals(clave)) {
                    expressions.add(Criteria.where("status").is(valor));
                } else if ("estado".equals(clave)) {
                    // Usamos regex i para ignorar mayúsculas/minúsculas en el estado
                    expressions.add(Criteria.where("status").regex("^" + valorStr + "$", "i"));
                } else if ("policyId".equals(clave) || "policy".equals(clave)) {
                    expressions.add(Criteria.where("policyId").is(valor));
                }
                // Agrega más mapeos aquí si es necesario
            });
        }

        if (!expressions.isEmpty()) {
            query.addCriteria(new Criteria().andOperator(expressions.toArray(new Criteria[0])));
        }

        // 3. Ejecutar búsqueda dinámica
        String col = (String) nlpResponse.getOrDefault("coleccion_detectada", "instances");
        String collectionName = col.toLowerCase();

        List<Map> resultados = mongoTemplate.find(query, Map.class, collectionName);
        List<Map<String, Object>> filasAplanadas = new ArrayList<>();

        // 4. Aplanamiento Dinámico
        for (Map registro : resultados) {
            Map<String, Object> fila = new LinkedHashMap<>();
            
            // Si es la colección 'instances', aplicamos tu lógica compleja
            if ("instances".equals(collectionName)) {
                String idObj = registro.getOrDefault("_id", "N/A").toString();
                fila.put("ID_TRAMITE", idObj.length() > 8 ? idObj.substring(0, 8) + "..." : idObj);
                fila.put("ESTADO_ACTUAL", registro.get("status"));
                fila.put("FECHA_CREACION", registro.get("createdAt") != null ? registro.get("createdAt").toString() : "-");

                // Perfil Efímero
                Object profileId = registro.get("profileId");
                if (profileId != null) {
                    EphemeralProfile perfil = profileRepo.findById(profileId.toString()).orElse(null);
                    if (perfil != null) {
                        fila.put("CIUDADANO_NOMBRE", perfil.getName());
                        fila.put("CIUDADANO_DOC", perfil.getDocumentId());
                    }
                }

                // CustomFields (globalRequirements)
                Map<String, Object> workflow = (Map<String, Object>) registro.get("workflow");
                if (workflow != null && workflow.containsKey("globalRequirements")) {
                    Map<String, Object> globalReq = (Map<String, Object>) workflow.get("globalRequirements");
                    if (globalReq != null && globalReq.containsKey("customFields")) {
                        Object customFieldsObj = globalReq.get("customFields");
                        if (customFieldsObj instanceof Map) {
                            Map<String, Object> cFields = (Map<String, Object>) customFieldsObj;
                            for (Map.Entry<String, Object> cf : cFields.entrySet()) {
                                fila.put("INI_" + cf.getKey().toUpperCase(), cf.getValue());
                            }
                        }
                    }
                }

                // Historial (history)
                List<Object> history = (List<Object>) registro.get("history");
                if (history != null) {
                    for (Object hObj : history) {
                        if (hObj instanceof Map) {
                            Map<String, Object> hMap = (Map<String, Object>) hObj;
                            if ("USER_SUBMIT".equals(hMap.get("action")) && hMap.containsKey("submittedData")) {
                                Map<String, Object> subData = (Map<String, Object>) hMap.get("submittedData");
                                if (subData != null && subData.containsKey("nodo")) {
                                    Map<String, Object> nodoData = (Map<String, Object>) subData.get("nodo");
                                    String nombreNodo = (String) hMap.get("nodeName");
                                    String prefijoNode = nombreNodo != null ? nombreNodo.replace(" ", "_").toUpperCase() : "NODO";

                                    for (Map.Entry<String, Object> entry : nodoData.entrySet()) {
                                        if (!"media".equals(entry.getKey())) {
                                            fila.put(prefijoNode + "_" + entry.getKey().toUpperCase(), entry.getValue());
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            } else {
                // APLANAMIENTO INTELIGENTE PARA CUALQUIER OTRA COLECCIÓN (Ej. users, documentos, policy)
                registro.forEach((key, value) -> {
                    if (value != null) {
                        String upperKey = key.toString().toUpperCase();
                        
                        // Si el valor es un objeto anidado (como el Role dentro de User)
                        if (value instanceof Map) {
                            Map<String, Object> mapValue = (Map<String, Object>) value;
                            // Intentamos extraer un nombre legible, si no hay, lo convertimos a texto
                            fila.put(upperKey, mapValue.getOrDefault("name", mapValue.toString()));
                        } 
                        // Excluimos contraseñas por seguridad en el reporte
                        else if (!upperKey.equalsIgnoreCase("PASSWORD") && !upperKey.equalsIgnoreCase("PASSWORDHASH")) {
                            // Para ObjectId, Booleanos, Fechas, etc., forzamos que sea un String plano
                            fila.put(upperKey, value.toString());
                        }
                    }
                });
            }
            
            filasAplanadas.add(fila);
        }

        // 5. Preparar la respuesta empaquetada
        Map<String, Object> resultadoFinal = new HashMap<>();
        resultadoFinal.put("formatoSalida", formatoSalida);
        
        if ("PANTALLA".equals(formatoSalida)) {
            resultadoFinal.put("data", filasAplanadas);
        } else {
            resultadoFinal.put("data", filasAplanadas);
            resultadoFinal.put("mensaje", "Formato " + formatoSalida + " detectado. Listo para render.");
        }

        return resultadoFinal;
    }
}