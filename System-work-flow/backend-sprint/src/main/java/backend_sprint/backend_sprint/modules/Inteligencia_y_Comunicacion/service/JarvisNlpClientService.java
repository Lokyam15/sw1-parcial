package backend_sprint.backend_sprint.modules.Inteligencia_y_Comunicacion.service;

import java.util.HashMap;
import java.util.Map;

import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

@Service
public class JarvisNlpClientService {

    private final RestTemplate restTemplate = new RestTemplate();
    
    // Si usas Docker, la URL será "http://fastapi-container:8000/..."
    private final String fastApiUrl = "http://backend-fastapi:8000/ia/v1/nlp/analyze-report"; 

    public Map<String, Object> traducirPromptConIA(String promptUsuario) {
        
        // 1. Armamos el payload que Python espera
        Map<String, String> requestPayload = new HashMap<>();
        requestPayload.put("prompt", promptUsuario);

        // 2. Spring Boot hace la petición POST a FastAPI a escondidas del usuario
        try {
            Map<String, Object> respuestaDePython = restTemplate.postForObject(
                fastApiUrl, 
                requestPayload, 
                Map.class
            );
            return respuestaDePython;
            
        } catch (Exception e) {
            System.err.println("❌ Fallo la conexión con el cerebro de Python: " + e.getMessage());
            throw new RuntimeException("Jarvis no está disponible en este momento.");
        }
    }
}