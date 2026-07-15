package backend_sprint.backend_sprint.modules.Motor.model;

import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;
import lombok.Getter;
import lombok.Setter;
import java.time.LocalDateTime;

@Document(collection = "audit_logs")
@Getter @Setter
public class AuditLog {
    @Id
    private String id;
    private String documentId;
    private String s3Key;
    private String action; // "LECTURA", "EDICION_INICIADA", "NUEVA_VERSION"
    private String userId;
    private String userName;
    private LocalDateTime timestamp = LocalDateTime.now();
}
