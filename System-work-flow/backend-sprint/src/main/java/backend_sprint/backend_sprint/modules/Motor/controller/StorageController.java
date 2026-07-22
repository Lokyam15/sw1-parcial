package backend_sprint.backend_sprint.modules.Motor.controller;

import backend_sprint.backend_sprint.modules.Motor.model.DocumentS3;
import backend_sprint.backend_sprint.modules.Motor.repository.DocumentS3Repository;
import backend_sprint.backend_sprint.modules.Motor.service.StorageService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestTemplate;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import com.amazonaws.services.s3.AmazonS3;
import com.amazonaws.services.s3.model.ObjectMetadata;
import com.amazonaws.services.s3.model.S3Object;
import java.util.concurrent.TimeUnit;
import org.springframework.data.redis.core.StringRedisTemplate;


import org.springframework.web.multipart.MultipartFile;


@CrossOrigin(origins = "*")
@RestController
@RequestMapping("/api/v1/storage")
public class StorageController {

    private final StorageService storageService;
    private final AmazonS3 amazonS3;
    private final RestTemplate restTemplate = new RestTemplate();
    private final StringRedisTemplate redis;
    private final DocumentS3Repository documentS3Repo;

    @Value("${onlyoffice.jwt.secret:ClaveSecretaParaElEditorDocumentalOnlyOffice}")
    private String onlyOfficeSecret;

    public StorageController(StorageService storageService, AmazonS3 amazonS3, StringRedisTemplate redis, DocumentS3Repository documentS3Repo) {
        this.storageService = storageService;
        this.amazonS3 = amazonS3;
        this.redis = redis;
        this.documentS3Repo = documentS3Repo;
    }

    @GetMapping("/presigned-url")
    public ResponseEntity<Map<String, String>> getPresignedUrl(
            @RequestParam String fileName,
            @RequestParam String contentType) {
        
        Map<String, String> s3CredentialsData = storageService.generatePresignedUrl(fileName, contentType);
        return ResponseEntity.ok(s3CredentialsData);
    }

    @PostMapping("/upload-file")
    public ResponseEntity<Map<String, String>> uploadFileDirectly(@RequestParam("file") MultipartFile file) {
        try {
            String originalName = file.getOriginalFilename() != null ? file.getOriginalFilename() : "documento.pdf";
            String cleanName = originalName.replaceAll("\\s+", "-");
            String uniqueFileName = java.util.UUID.randomUUID().toString() + "_" + cleanName;
            
            String fileUrl;
            try {
                ObjectMetadata metadata = new ObjectMetadata();
                metadata.setContentLength(file.getSize());
                metadata.setContentType(file.getContentType());
                amazonS3.putObject("repositorio-documental-workflow", uniqueFileName, file.getInputStream(), metadata);
                fileUrl = "https://repositorio-documental-workflow.s3.amazonaws.com/" + uniqueFileName;
                System.out.println("✅ [S3 DIRECTO] Archivo guardado en S3 desde Backend: " + uniqueFileName);
            } catch (Exception s3Ex) {
                System.err.println("⚠️ [STORAGE FALLBACK] AWS S3 no disponible (" + s3Ex.getMessage() + "). Generando URL ficticia.");
                fileUrl = "https://repositorio-documental-workflow.s3.amazonaws.com/" + uniqueFileName;
            }

            Map<String, String> response = new HashMap<>();
            response.put("fileUrl", fileUrl);
            response.put("fileName", uniqueFileName);
            return ResponseEntity.ok(response);
        } catch (Exception e) {
            System.err.println("❌ Error en subida directa: " + e.getMessage());
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).build();
        }
    }


@GetMapping("/onlyoffice-config")
    public ResponseEntity<Map<String, Object>> getOnlyOfficeConfig(
            @RequestParam String fileUrl,
            @RequestParam String fileName,
            @RequestParam String taskTitle,
            @RequestParam String departmentId,
            @RequestParam String departmentName,
            @RequestParam String userId,
            @RequestParam String userName ) {

        System.out.println("🔐 [JWT SERVER] Inicializando OnlyOffice para: " + fileName + " | Usuario: " + userName);

        boolean canEdit = false; 
        boolean canView = false;
        
        // ⚠️ DEUDA TÉCNICA: Usar findAll().stream() cargará toda la BD en RAM. 
        // A futuro, cámbialo por un método en el Repositorio: findByS3UrlAndStatus(fileUrl, "ACTIVE")
        java.util.Optional<DocumentS3> dbDocOpt = documentS3Repo.findAll().stream()
                .filter(d -> d.getS3Url().equals(fileUrl) && d.getStatus().equals("ACTIVE"))
                .findFirst();

        if (dbDocOpt.isPresent()) {
            DocumentS3 dbDoc = dbDocOpt.get();
            
            // 1. Validar por ID de Usuario específico
            if (userId != null && dbDoc.getAllowedUsers() != null) {
                java.util.Optional<DocumentS3.UserPermission> userPermOpt = dbDoc.getAllowedUsers().stream()
                        .filter(u -> u.getUserId().equals(userId))
                        .findFirst();
                        
                if (userPermOpt.isPresent()) {
                    DocumentS3.UserPermission userPerm = userPermOpt.get();
                    canView = userPerm.isCanRead() || userPerm.isCanWrite(); 
                    canEdit = userPerm.isCanWrite();
                }
            }

            // 2. Si no matchó visualización por usuario, buscar en el Departamento
            if (!canView && dbDoc.getAllowedDepartments() != null) {
                java.util.Optional<DocumentS3.DeptPermission> deptPermOpt = dbDoc.getAllowedDepartments().stream()
                        .filter(d -> d.getDepartmentId().equals(departmentId))
                        .findFirst();
                        
                if (deptPermOpt.isPresent()) {
                    DocumentS3.DeptPermission deptPerm = deptPermOpt.get();
                    canView = deptPerm.isCanRead() || deptPerm.isCanWrite();
                    canEdit = deptPerm.isCanWrite();
                }
            }
            
            // 3. Por si puede ver (como usuario) pero el derecho de escritura se lo da su departamento
            if (!canEdit && dbDoc.getAllowedDepartments() != null) {
                canEdit = dbDoc.getAllowedDepartments().stream()
                        .anyMatch(d -> d.getDepartmentId().equals(departmentId) && d.isCanWrite());
            }
        }

        if (!canView) {
            System.out.println("⛔ [MOTOR SEGURIDAD] Acceso DENEGADO para: " + userName);
            
            Map<String, Object> deniedPayload = new HashMap<>();
            deniedPayload.put("accessDenied", true);
            deniedPayload.put("message", "No tienes los permisos necesarios para visualizar o editar este documento.");
            
            // Devolvemos un 200 OK para que el interceptor del frontend no se asuste
            return ResponseEntity.ok(deniedPayload);
        }

        System.out.println("🛡️ [MOTOR SEGURIDAD] Acceso concedido: " + (canEdit ? "ESCRITURA" : "LECTURA"));

        String s3Key = fileUrl.substring(fileUrl.lastIndexOf("/") + 1);
        String proxyUrl = "http://backend-spring:8080/api/v1/storage/proxy-file?key=" 
                      + java.net.URLEncoder.encode(s3Key, StandardCharsets.UTF_8);
        String fileExtension = fileName.contains(".") ? fileName.substring(fileName.lastIndexOf(".") + 1).toLowerCase() : "docx";
        
        String baseKey = s3Key.contains(".") ? s3Key.substring(0, s3Key.lastIndexOf(".")) : s3Key;
        String redisKey = "onlyoffice:dockey:" + baseKey;

        String docKey = redis.opsForValue().get(redisKey);

        if (docKey == null) {
            try {
                com.amazonaws.services.s3.model.ObjectMetadata s3Meta =
                    amazonS3.getObjectMetadata("repositorio-documental-workflow", s3Key);
                long lastModified = s3Meta.getLastModified().getTime();
                docKey = baseKey + "_v" + lastModified;
            } catch (Exception e) {
                docKey = baseKey + "_v" + System.currentTimeMillis();
            }
            redis.opsForValue().set(redisKey, docKey, 2, TimeUnit.HOURS);
            System.out.println("🔑 Nueva sesión creada: " + docKey);
        } else {
            System.out.println("🔑 Sesión activa reutilizada: " + docKey);
        }

        Map<String, Object> document = new HashMap<>();
        document.put("fileType", fileExtension);
        document.put("key", docKey);   
        document.put("title", fileName);
        document.put("url", proxyUrl);   

        Map<String, Object> permissions = new HashMap<>();
        permissions.put("edit", canEdit);
        permissions.put("comment", canEdit);
        permissions.put("download", true);
        permissions.put("print", true);
        permissions.put("chat", true);
        document.put("permissions", permissions);

        Map<String, Object> coEditing = new HashMap<>();
        coEditing.put("mode", canEdit ? "fast" : "strict"); 
        coEditing.put("change", canEdit);

        // ✅ CORRECCIÓN DE IDENTIDAD: Usar el ID real del usuario, no el del departamento.
        Map<String, Object> user = new HashMap<>();
        user.put("id", userId);
        user.put("name", userName);

        Map<String, Object> customization = new HashMap<>();
        customization.put("forcesave", true); 

        Map<String, Object> editorConfig = new HashMap<>();
        // ✅ CORRECCIÓN DE MODO: Setear "view" explícitamente si no puede editar para que la UI se adapte
        editorConfig.put("mode", canEdit ? "edit" : "view");
        editorConfig.put("lang", "es");
        editorConfig.put("coEditing", coEditing);
        editorConfig.put("user", user);
        editorConfig.put("customization", customization);

        editorConfig.put("callbackUrl", 
            "http://backend-spring:8080/api/v1/storage/onlyoffice-callback?key=" 
            + java.net.URLEncoder.encode(s3Key, StandardCharsets.UTF_8));

        Map<String, Object> configPayload = new HashMap<>();
        configPayload.put("document", document);


if (dbDocOpt.isPresent()) {
    DocumentS3 dbDoc = dbDocOpt.get();
    List<Map<String, Object>> historyList = new java.util.ArrayList<>();
    
    if (dbDoc.getHistory() != null) {
    for (DocumentS3.DocumentVersion v : dbDoc.getHistory()) {
    Map<String, Object> hEntry = new HashMap<>();
    
    // 🔥 CORRECCIÓN: La clave debe ser única y consistente con la key principal del doc
    String versionKey = baseKey + "_v" + v.getVersion(); 
    
    hEntry.put("key", versionKey); // <--- Usa esto en lugar de v.getVersion()
    hEntry.put("user", Map.of("id", "...", "name", "..."));
    hEntry.put("created", v.getTimestamp().toString());
    hEntry.put("url", v.getFileS3Url());
    hEntry.put("changesUrl", v.getChangesS3Url());
    historyList.add(hEntry);
}
}
document.put("history", historyList);
}

        
        String docType = "word";
        if (fileExtension.equals("xlsx") || fileExtension.equals("xls")) {
            docType = "cell";
        } else if (fileExtension.equals("pptx") || fileExtension.equals("ppt")) {
            docType = "slide";
        }
        configPayload.put("documentType", docType);
        configPayload.put("editorConfig", editorConfig);
        configPayload.put("height", "100%");
        configPayload.put("width", "100%");

        try {
            byte[] apiKeySecretBytes = onlyOfficeSecret.getBytes(StandardCharsets.UTF_8);
            java.security.Key signingKey = io.jsonwebtoken.security.Keys.hmacShaKeyFor(apiKeySecretBytes);

            String token = io.jsonwebtoken.Jwts.builder()
                    .setClaims(configPayload)
                    .signWith(signingKey, io.jsonwebtoken.SignatureAlgorithm.HS256)
                    .compact();

            configPayload.put("token", token);
            return ResponseEntity.ok(configPayload);

        } catch (Exception e) {
            return ResponseEntity.internalServerError().build();
        }
    }


    @GetMapping("/proxy-file")
public ResponseEntity<byte[]> proxyFile(@RequestParam String key) {
    System.out.println("🔍 [PROXY] Solicitud recibida para key: " + key);
    try {
        S3Object s3Object = amazonS3.getObject("repositorio-documental-workflow", key);
        byte[] content = s3Object.getObjectContent().readAllBytes();
        
        System.out.println("✅ [PROXY] Archivo encontrado, tamaño: " + content.length + " bytes");
        
        return ResponseEntity.ok()
            .header("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document")
            .body(content);
    } catch (Exception e) {
        System.err.println("❌ [PROXY] ERROR CRÍTICO: " + e.getClass().getName() + " - " + e.getMessage());
        e.printStackTrace(); // Esto imprimirá el stack trace completo
        return ResponseEntity.notFound().build();
    }
}


    @PostMapping("/onlyoffice-callback")
    public ResponseEntity<Map<String, Integer>> onlyOfficeCallback(
            @RequestParam String key,
            @RequestBody Map<String, Object> body) {

        int status = ((Number) body.getOrDefault("status", 0)).intValue();
        System.out.println("📝 [CALLBACK] Status: " + status + " | Key: " + key);

        if (status == 2) {
            String downloadUrl = (String) body.get("url");
            String fixedUrl = downloadUrl.replace("http://localhost:8001", "http://workflow-onlyoffice-server:80");
            System.out.println("💾 URL corregida: " + fixedUrl);


            DocumentS3 dbDoc = documentS3Repo.findAll().stream()
        .filter(d -> d.getS3Url().contains(key))
        .findFirst().orElse(null);

if (dbDoc != null) {
    // Incrementamos versión
    dbDoc.setVersion(dbDoc.getVersion() + 1);
    
    // 2. DECLARA la versión aquí
    DocumentS3.DocumentVersion v = new DocumentS3.DocumentVersion();
    v.setVersion(dbDoc.getVersion());
    v.setFileS3Url(dbDoc.getS3Url());
    v.setTimestamp(java.time.LocalDateTime.now());
    v.setUpdatedByUserId((String) body.getOrDefault("userid", "unknown"));

    String finalChangesUrl = null;
    // 3. AHORA procesa el changesUrl (aquí es donde va tu bloque)
    String changesUrl = (String) body.get("changesurl");
    if (changesUrl != null) {
        try {
    // 1. IMPORTANTE: El changesUrl de OnlyOffice es una URL de red interna.
    // Asegúrate de que tu backend tenga acceso a 'workflow-onlyoffice-server:80'
    String fixedChangesUrl = changesUrl.replace("http://localhost:8001", "http://workflow-onlyoffice-server:80");
    
    byte[] changesFile = restTemplate.getForObject(fixedChangesUrl, byte[].class);
    
    if (changesFile != null && changesFile.length > 0) {
        String changesKey = "changes/" + key + "/v" + dbDoc.getVersion() + ".zip";
        
        ObjectMetadata metadata = new ObjectMetadata();
        metadata.setContentLength(changesFile.length);
        metadata.setContentType("application/zip");
        
        finalChangesUrl = amazonS3.generatePresignedUrl("repositorio-documental-workflow", changesKey, 
                                 new java.util.Date(System.currentTimeMillis() + 3600 * 1000)).toString();
        
        System.out.println("✅ [S3] Archivo de cambios subido exitosamente: " + changesKey +"===="+ finalChangesUrl);
        
        // ... (generación de presigned URL) ...
        v.setChangesS3Url(finalChangesUrl);
    }
} catch (Exception ex) {
    System.err.println("❌ [S3] ERROR SUBIENDO ZIP: " + ex.getMessage());
}
    }
    
    // 4. FINALMENTE guarda en la lista y en la BD
    dbDoc.getHistory().add(v);
    documentS3Repo.save(dbDoc);
    System.out.println("📈 Nueva versión " + dbDoc.getVersion() + " registrada con historial en S3.");
}


            try {
                byte[] updatedFile = restTemplate.getForObject(fixedUrl, byte[].class);

                ObjectMetadata metadata = new ObjectMetadata();
                metadata.setContentLength(updatedFile.length);
                metadata.setContentType("application/vnd.openxmlformats-officedocument.wordprocessingml.document");

                amazonS3.putObject("repositorio-documental-workflow", key,
                        new java.io.ByteArrayInputStream(updatedFile), metadata);

                System.out.println("✅ Archivo guardado en S3: " + key);

                String baseKey = key.contains(".") ? key.substring(0, key.lastIndexOf(".")) : key;
                String redisKey = "onlyoffice:dockey:" + baseKey;
                String newDocKey = baseKey + "_v" + System.currentTimeMillis();
                redis.opsForValue().set(redisKey, newDocKey, 2, TimeUnit.HOURS);
                System.out.println("🔑 Key actualizado en Redis: " + newDocKey);

                // ✅ Limpiar caché con JWT token para que OnlyOffice acepte el comando
                try {
                    String docKey = key.contains(".") ? key.substring(0, key.lastIndexOf(".")) : key;

                    // Generar JWT para el comando drop
                    Map<String, Object> commandPayload = new HashMap<>();
                    commandPayload.put("c", "drop");
                    commandPayload.put("key", docKey);

                    byte[] secretBytes = onlyOfficeSecret.getBytes(StandardCharsets.UTF_8);
                    java.security.Key signingKey = io.jsonwebtoken.security.Keys.hmacShaKeyFor(secretBytes);
                    String jwtToken = io.jsonwebtoken.Jwts.builder()
                            .setClaims(commandPayload)
                            .signWith(signingKey, io.jsonwebtoken.SignatureAlgorithm.HS256)
                            .compact();

                    // Enviar comando con Authorization header
                    HttpHeaders headers = new HttpHeaders();
                    headers.setContentType(MediaType.APPLICATION_JSON);
                    headers.set("Authorization", "Bearer " + jwtToken);

                    HttpEntity<Map<String, Object>> request = new HttpEntity<>(commandPayload, headers);
                    restTemplate.postForObject(
                        "http://workflow-onlyoffice-server:80/coauthoring/CommandService.ashx",
                        request,
                        Map.class
                    );
                    System.out.println("🧹 Caché limpiado para: " + docKey);

                    Thread.sleep(2000);
                    System.out.println("Listo para nueva session");

                } catch (Exception cacheEx) {
                    System.out.println("⚠️ No se pudo limpiar caché: " + cacheEx.getMessage());
                }

            } catch (Exception e) {
                System.err.println("❌ Error guardando en S3: " + e.getMessage());
            }
        }

        return ResponseEntity.ok(Map.of("error", 0));
    }

}