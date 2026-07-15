import { HttpInterceptorFn, HttpRequest, HttpHandlerFn, HttpEvent } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import Swal from 'sweetalert2';

export const networkInterceptor: HttpInterceptorFn = (req: HttpRequest<unknown>, next: HttpHandlerFn): Observable<HttpEvent<unknown>> => {
  
  // 1. Si es una petición GET (leer datos), la dejamos pasar 
  // para que el Service Worker la maneje desde la caché.
  if (req.method === 'GET') {
    return next(req);
  }

  // 2. Si es POST, PUT o DELETE (escribir datos) y NO hay internet:
  if (!navigator.onLine) {
    Swal.fire({
      icon: 'warning',
      title: 'Sin Conexión a Internet',
      text: 'Puedes seguir navegando, pero necesitas conexión para crear o modificar trámites.',
      background: '#141414',
      color: '#ffffff',
      confirmButtonColor: '#10b981'
    });
    
    // Bloqueamos la petición y lanzamos un error silencioso
    return throwError(() => new Error('Sin conexión a internet. Petición bloqueada por el interceptor.'));
  }

  // 3. Si hay internet, la petición sigue su curso normal hacia el backend
  return next(req);
};