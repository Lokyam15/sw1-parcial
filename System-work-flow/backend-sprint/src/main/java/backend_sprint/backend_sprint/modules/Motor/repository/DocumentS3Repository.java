package backend_sprint.backend_sprint.modules.Motor.repository;

import java.util.Optional;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;
import backend_sprint.backend_sprint.modules.Motor.model.DocumentS3;

@Repository
public interface DocumentS3Repository extends MongoRepository<DocumentS3, String> {
    // Para cuando necesites buscar el archivo editable de una tarea previa
    Optional<DocumentS3> findByInstanceIdAndNodeIdAndStatus(String instanceId, String nodeId, String status);
}
