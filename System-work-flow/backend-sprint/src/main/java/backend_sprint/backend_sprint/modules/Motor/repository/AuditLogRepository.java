package backend_sprint.backend_sprint.modules.Motor.repository;

import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;
import backend_sprint.backend_sprint.modules.Motor.model.AuditLog;

@Repository
public interface AuditLogRepository extends MongoRepository<AuditLog, String> {
    

}