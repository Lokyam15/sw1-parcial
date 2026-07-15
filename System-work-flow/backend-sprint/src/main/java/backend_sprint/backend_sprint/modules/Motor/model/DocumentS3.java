package backend_sprint.backend_sprint.modules.Motor.model;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;
import lombok.Getter;
import lombok.Setter;

@Document(collection = "documents")
@Getter @Setter
public class DocumentS3 {
    @Id
    private String id;
    private String instanceId;
    private String nodeId;
    private String fileName;
    private String fileType; // "docx", "pdf", "xlsx", etc.
    private String s3Url;
    private int version = 1;
    private String status = "ACTIVE"; // ACTIVE, ARCHIVED, LOCKED
    
    private List<DeptPermission> allowedDepartments = new ArrayList<>();
    

    private List<UserPermission> allowedUsers = new ArrayList<>();

    private String updatedBy;
    private LocalDateTime createdAt = LocalDateTime.now();
    private LocalDateTime updatedAt = LocalDateTime.now();

    private List<DocumentVersion> history = new ArrayList<>();

    @Getter @Setter
    public static class DocumentVersion {
        private int version;
        private String fileS3Url;       // URL permanente
        private String changesS3Url;    // URL del .zip de cambios de OnlyOffice
        private String updatedByUserId;
        private String historyJson;     // El JSON de historial que envía OnlyOffice
        private LocalDateTime timestamp = LocalDateTime.now();
    }

    @Getter @Setter
    public static class DeptPermission {
        private String departmentId;
        private boolean canRead;
        private boolean canWrite;
    }

    @Getter @Setter
    public static class UserPermission {
        private String userId;
        private boolean canRead;
        private boolean canWrite;
    }
}