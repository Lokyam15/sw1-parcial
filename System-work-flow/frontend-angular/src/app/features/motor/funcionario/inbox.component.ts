import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SseService } from './service/sse.service';
import { InstanceService } from '../perfilEfimero/service/instance.service';
import { DynamicField, DynamicModalTaskComponent, ModalConfig } from '../../../ui/components/modal/dynamic-modal-task.component';
import { Subscription } from 'rxjs';
import Swal from 'sweetalert2';
import { environment } from '../../../../environments/environment.prod';
import { S3StorageService } from '../service_global/s3-storage.service';


declare const DocsAPI: any;

interface Toast {
    id: number;
    title: string;
    message: string;
}

@Component({
    selector: 'app-inbox',
    standalone: true,
    imports: [CommonModule, DynamicModalTaskComponent], // 🚀 IMPORTA EL COMPONENTE AQUÍ
    templateUrl: './inbox.component.html'
})
export class InboxComponent implements OnInit, OnDestroy {

    mostrarEditorOnlyOffice = false;
    archivoActualNombre = '';

    mostrarVisorMedia = false;
    tipoMedia: 'photo' | 'video' | 'audio' | null = null;
    urlMediaActual = '';

    pendingTasks: any[] = [];
    isLoading = true;
    department = localStorage.getItem("department");
    departamentId = localStorage.getItem("departamentId");
    userId = localStorage.getItem('id');
    userName = localStorage.getItem('user');
    toasts: Toast[] = [];
    private toastCounter = 0;

    // --- VARIABLES DEL MODAL DINÁMICO ---
    selectedTask: any = null;
    isModalOpen = false; // Controla si el modal se ve o no
    modalConfig!: ModalConfig; // La configuración que le pasaremos
    isSubmitting = false;

    private sseSubscription!: Subscription;

    constructor(
        private sseService: SseService,
        private instanceService: InstanceService,
        private s3Service: S3StorageService
    ) { }

    ngOnInit(): void {
        this.loadPendingTasks();
        this.escucharNotificaciones();
    }


    escucharNotificaciones(): void {
        this.sseSubscription = this.sseService.notifications$.subscribe({
            next: (mensaje) => {
                // 1. Mostrar el mensaje visualmente usando tu sistema de toasts
                this.showToast('Actualización en tiempo real', mensaje);

                // 2. 🚀 LA MAGIA: Recargar la lista de tareas automáticamente
                console.log("🔔 Notificación recibida, recargando bandeja...");
                this.loadPendingTasks();
            },
            error: (err) => {
                console.error("❌ Error en la suscripción SSE del Inbox:", err);
            }
        });
    }

    ngOnDestroy(): void {
        if (this.sseSubscription) {
            this.sseSubscription.unsubscribe();
            console.log("🔌 Suscripción SSE del Inbox cerrada para evitar fugas de memoria.");
        }
    }

    loadPendingTasks(): void {
        this.isLoading = true;
        const deptId = this.departamentId || "";

        this.instanceService.getPendingTasks(deptId).subscribe({
            next: (data) => {
                this.pendingTasks = data;
                this.isLoading = false;
                console.log("Trámites pendientes cargados:", this.pendingTasks);
            },
            error: (err) => {
                this.isLoading = false;
                this.showToast('Error', 'No se pudieron cargar los trámites pendientes.');
            }
        });
    }

    // 🚀 NUEVO ENFOQUE: Fetch en tiempo real del Expediente
    openTask(taskSummary: any) {
        this.selectedTask = taskSummary;

        // 1. Extraemos los datos básicos del nodo que vienen en el resumen
        const node = taskSummary.nodeData;
        const config = node.configuration;

        const mappedFields: DynamicField[] = (config.formFields || []).map((f: any) => ({
            name: f.label,
            label: f.label.replace(/_/g, ' ').toUpperCase(),
            type: f.type,
            required: true,
            options: f.options || []
        }));

        // Ponemos el botón en "cargando" visualmente si lo deseas
        console.log(`Buscando expediente completo para la Instancia ID: ${taskSummary.id}...`);

        // 2. 🚀 LLAMADA AL BACKEND PARA TRAER LA INSTANCIA COMPLETA
        this.instanceService.getInstanceById(taskSummary.id).subscribe({
            next: (fullInstance) => {
                console.log("📥 Expediente completo recibido:", fullInstance);

                let expediente: any[] = [];

                // A) Datos iniciales del ciudadano (Vienen del workflow recién consultado)
                if (fullInstance.workflow && fullInstance.workflow.globalRequirements) {
                    const initialData = fullInstance.workflow.globalRequirements;
                    expediente.push({
                        titulo: "Solicitud Inicial del Ciudadano",
                        datos: initialData.customFields || {},
                        media: this.s3Service.normalizarMediaParaUI(initialData.media),
                        fecha: fullInstance.createdAt
                    });
                }

                // B) Tareas previas completadas (Vienen del history recién consultado)
                if (fullInstance.history && Array.isArray(fullInstance.history)) {
                    // Filtramos solo los eventos donde un humano envió datos
                    const enviosAnteriores = fullInstance.history.filter((h: any) => h.action === 'USER_SUBMIT');

                    enviosAnteriores.forEach((envio: any) => {
                        // Buscamos el nombre del nodo buscando el evento SYSTEM_VISITED_NODE
                        const nodoInfo = fullInstance.history.find((h: any) => h.nodeId === envio.nodeId && h.action === 'SYSTEM_VISITED_NODE');
                        const nombreTarea = nodoInfo ? nodoInfo.nodeName : 'Tarea Anterior';

                        if (envio.submittedData && envio.submittedData.nodo) {
                            const datosTarea = { ...envio.submittedData.nodo };
                            const media = datosTarea.media || null;
                            delete datosTarea.media; // Quitamos media para que no se imprima como texto

                            expediente.push({
                                titulo: nombreTarea,
                                datos: datosTarea,
                                media: this.s3Service.normalizarMediaParaUI(media),
                                fecha: envio.timestamp
                            });
                        }
                    });
                }

                // 3. ARMAMOS LA CONFIGURACIÓN DEL MODAL
                this.modalConfig = {
                    title: node.name || 'Completar Tarea',
                    description: node.description || 'Por favor complete los campos requeridos para avanzar el flujo.',
                    showProfileFields: false,
                    customFields: mappedFields,
                    mediaRequirements: config.multimedia || { photo: false, document: false, audio: false, video: false },
                    mediaLabels: config.mediaLabels,

                    // 🚀 LE PASAMOS EL EXPEDIENTE RECIÉN CALCULADO
                    previousData: expediente
                };

                // 4. AHORA SÍ, ABRIMOS EL MODAL
                this.isModalOpen = true;
            },
            error: (err) => {
                console.error("❌ Error al traer el expediente completo:", err);
                this.showToast('Error', 'No se pudo cargar el expediente del trámite.');
            }
        });
    }





    closeTask() {
        this.isModalOpen = false;
        this.selectedTask = null;
    }

    // 🚀 RECIBE TODO: Campos dinámicos + Objetos File de multimedia
    // 🚀 RECIBE TODO: Campos dinámicos + Objetos File de multimedia
    async submitTask(taskData: any) {
        if (!this.selectedTask) return;
        this.isSubmitting = true;

        // 🚀 CORRECCIÓN 2: La ruta correcta hacia los archivos físicos
        const media = taskData.nodo.media;

        console.log("📤 Datos recibidos del modal (Antes de Cloudinary):", taskData);

        try {
            const tareasDeSubida = [];

            if (media.photo) tareasDeSubida.push(this.s3Service.uploadToAmazonS3(media.photo).then(url => media.photo = url));
            if (media.document) tareasDeSubida.push(this.s3Service.uploadToAmazonS3(media.document).then(url => media.document = url));
            if (media.audio) tareasDeSubida.push(this.s3Service.uploadToAmazonS3(media.audio).then(url => media.audio = url));
            if (media.video) tareasDeSubida.push(this.s3Service.uploadToAmazonS3(media.video).then(url => media.video = url));

            if (tareasDeSubida.length > 0) await Promise.all(tareasDeSubida);

            // 🚀 Objeto relacional estructurado mediante el Hub único
            taskData.nodo.media = {
                photo: this.s3Service.construirEstructuraMedia(media.photo),
                document: this.s3Service.construirEstructuraMedia(media.document),
                audio: this.s3Service.construirEstructuraMedia(media.audio),
                video: this.s3Service.construirEstructuraMedia(media.video)
            };

            console.log("✅ URLs de Cloudinary inyectadas correctamente:", taskData);

            // Enviamos el ID de la instancia y el objeto con TODAS las respuestas (Ahora con URLs)
            this.instanceService.completeTask(this.selectedTask.id, this.selectedTask.nodeData.id, taskData).subscribe({
                next: (response) => {
                    this.isSubmitting = false;
                    this.closeTask();
                    this.loadPendingTasks();
                    this.showToast('Éxito', 'La tarea ha sido procesada correctamente.');
                },
                error: (err) => {
                    this.isSubmitting = false;
                    console.error("❌ Error al avanzar el motor:", err);
                    this.showToast('Error', 'No se pudo completar la tarea en el servidor.');
                }
            });
        } catch (error) {
            this.isSubmitting = false;
            console.error("❌ Fallo en la subida a Cloudinary:", error);
            alert('Hubo un error al subir los archivos. Intenta de nuevo.');
        }
    }

    showToast(title: string, message: string): void {
        const id = ++this.toastCounter;
        this.toasts.push({ id, title, message });
        setTimeout(() => this.removeToast(id), 5000);
    }
    removeToast(id: number): void {
        this.toasts = this.toasts.filter(t => t.id !== id);
    }




    redirigirAOnlyOffice(event: any) {
        console.log("📥 Evento recibido en redirigirAOnlyOffice:", event);

        // 🚀 EXTRACCIÓN ULTRA SEGURA DE LA URL (Soporta strings u objetos relacionales de Mongo)
        let s3Url = event.url?.currentUrl || event.url || '';
        let originalTitle = event.title || 'documento.docx';

        if (!s3Url && event && typeof event === 'object') {
            s3Url = event.currentUrl || event.document?.currentUrl || '';
        }

        if (!s3Url) {
            Swal.fire('Error', 'No se encontró la URL del archivo.', 'error');
            this.cerrarEditor();
            return;
        }

        // 2. Deducir nombre limpio y extensión real de S3
        const urlParts = s3Url.split('/');
        const fileNameWithUuid = urlParts[urlParts.length - 1].split('?')[0]; // Limpiamos query params de AWS
        
        this.archivoActualNombre = fileNameWithUuid.includes('_') 
            ? decodeURIComponent(fileNameWithUuid.substring(fileNameWithUuid.indexOf('_') + 1)) 
            : decodeURIComponent(fileNameWithUuid);

        
        Swal.fire({
            title: 'Verificando seguridad...',
            text: 'Validando credenciales de acceso',
            allowOutsideClick: false,
            background: '#0f172a', 
            color: '#ffffff',
            didOpen: () => { Swal.showLoading(); }
        });

        // 3. 🚀 CONSUMO ULTRA OPTIMIZADO: Llamamos al nuevo método del servicio
        this.s3Service.getOnlyOfficeConfig(
            s3Url, 
            this.archivoActualNombre, 
            this.selectedTask?.nodeData?.name || 'Revisión',
            this.departamentId || 'admin',
            this.department || 'UAGRM',
            this.userId || '',
            this.userName || ''
        ).subscribe({
            next: (configFirmadaPorJava) => {
                Swal.close(); // Ocultamos el cargando

                // 🛑 1. VALIDAMOS EL SOFT DENIAL (Rechazo sin cerrar sesión)
                if (configFirmadaPorJava.accessDenied) {
                    Swal.fire({
                        icon: 'warning',
                        title: 'Acceso Denegado',
                        text: configFirmadaPorJava.message || 'No tienes permisos para visualizar este archivo.',
                        background: '#0f172a',
                        color: '#ffffff',
                        confirmButtonColor: '#1d4ed8'
                    });
                    return; // Nos detenemos aquí. El modal de la tarea sigue intacto.
                }

                // ✅ 2. SI HAY PERMISO, extraemos la URL segura (Proxy) y la extensión
                this.isModalOpen = false; // Cerramos el modal de la tarea para mostrar el visor
                const proxyUrl = configFirmadaPorJava.document?.url || s3Url;
                
                const extension = this.archivoActualNombre.split('.').pop()?.toLowerCase() || '';
                const esImagen = ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(extension);
                const esVideo = ['mp4', 'webm', 'ogg', 'mov'].includes(extension);
                const esAudio = ['mp3', 'wav', 'm4a'].includes(extension);

                // 3. DECIDIMOS QUÉ VISOR ABRIR
                if (esImagen || esVideo || esAudio) {
                    // Es Multimedia -> Usamos visor nativo
                    this.tipoMedia = esImagen ? 'photo' : (esVideo ? 'video' : 'audio');
                    this.urlMediaActual = s3Url;
                    this.mostrarVisorMedia = true;
                } else {
                    // Es Documento -> Usamos OnlyOffice
                    this.mostrarVisorMedia = false;
                    this.mostrarEditorOnlyOffice = true;
                    setTimeout(() => {
                        try {
                            new DocsAPI.DocEditor('onlyoffice-inbox-container', configFirmadaPorJava);
                        } catch (error) {
                            console.error("Error en DocsAPI:", error);
                        }
                    }, 150);
                }
            },
            error: (err) => {
                Swal.close();
                // Respaldo por si el backend lanza un 403 puro en vez del json de denegación
                if (err.status === 403) {
                    Swal.fire('Acceso Denegado', 'Permisos insuficientes para ver este documento.', 'warning');
                } else {
                    Swal.fire('Error de Firma', 'El servidor rechazó la solicitud criptográfica.', 'error');
                }
            }
        });
    }


    // 3. AGREGA EL MÉTODO PARA CERRAR LA MEDIA
    cerrarVisorMedia() {
        this.mostrarVisorMedia = false;
        this.urlMediaActual = '';
        this.tipoMedia = null;
        this.isModalOpen = true; // Volvemos al formulario para seguir trabajando
    }

    // 4. ASEGÚRATE DE QUE cerrarEditor VUELVA AL MODAL
    cerrarEditor() {
        this.mostrarEditorOnlyOffice = false;
        this.isModalOpen = true; // Volvemos al formulario
    }
}