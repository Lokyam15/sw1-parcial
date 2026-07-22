package backend_sprint.backend_sprint.modules.Motor.service;

import com.amazonaws.HttpMethod;
import com.amazonaws.services.s3.AmazonS3;
import com.amazonaws.services.s3.model.GeneratePresignedUrlRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.HashMap;
import java.util.Map;

@Service
public class StorageService {

    private final AmazonS3 amazonS3;

    @Value("${aws.s3.bucket-name}")
    private String bucketName;

    public StorageService(AmazonS3 amazonS3) {
        this.amazonS3 = amazonS3;
    }

    public Map<String, String> generatePresignedUrl(String fileName, String contentType) {
        // 1. Limpiamos espacios solo para el almacenamiento físico de S3, manteniendo
        // el texto legible
        String cleanName = fileName.replaceAll("\\s+", "-");

        // 🚀 LA SOLUCIÓN: El nombre físico en S3 será el UUID + UN GUION + el nombre
        // original limpio
        // Ejemplo: 0cef7e98-9d02..._Este-es-un-documento-de-prueba.docx
        String uniqueFileName = java.util.UUID.randomUUID().toString() + "_" + cleanName;

        java.util.Date expiration = new java.util.Date();
        expiration.setTime(expiration.getTime() + 1000 * 60 * 15); // 15 minutos

        com.amazonaws.services.s3.model.GeneratePresignedUrlRequest request = new com.amazonaws.services.s3.model.GeneratePresignedUrlRequest(
                "repositorio-documental-workflow", uniqueFileName)
                .withMethod(com.amazonaws.HttpMethod.PUT)
                .withContentType(contentType)
                .withExpiration(expiration);

        String uploadUrl = amazonS3.generatePresignedUrl(request).toString();

        // Esta URL es la que se guardará impecable en MongoDB
        String finalFileUrl = "https://repositorio-documental-workflow.s3.amazonaws.com/" + uniqueFileName;

        Map<String, String> s3Credentials = new HashMap<>();
        s3Credentials.put("uploadUrl", uploadUrl);
        s3Credentials.put("fileUrl", finalFileUrl);

        System.out.println("📦 [S3 BLINDADO] Archivo preparado con estructura mixta: " + uniqueFileName);
        return s3Credentials;
    }

    public String generateGetPresignedUrl(String key) {
        java.util.Date expiration = new java.util.Date();
        expiration.setTime(expiration.getTime() + 1000 * 60 * 15); // 15 minutos de vida

        GeneratePresignedUrlRequest request = new GeneratePresignedUrlRequest(bucketName, key)
                .withMethod(HttpMethod.GET)
                .withExpiration(expiration);

        return amazonS3.generatePresignedUrl(request).toString();
    }
}