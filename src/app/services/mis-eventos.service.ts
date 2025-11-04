import { Injectable } from '@angular/core';
import { Observable, forkJoin, map, of } from 'rxjs';
import { HttpClient } from '@angular/common/http';
import { EventoService } from './evento.service';
import { ArchivoEventoService } from './archivo-evento.service';
import { AuthService } from '../core/services/auth.service';
import { ColaboradoresService } from './colaboradores.service';
import { environment } from '../../environments/environment';
import { switchMap, catchError, mergeMap } from 'rxjs/operators';

export interface Evento {
  id: number | string;
  title: string;
  date: string;
  time: string;
  location: string;
  image: string;
  creator: string;
  collaborator: string;  // Mantener por compatibilidad
  collaborators: any[];  // Lista de colaboradores (objetos Usuario)
  interested: number;
  description: string;
  status: 'creado' | 'borrador' | 'publicado' | 'finalizado';
  fechaHoraEvento?: string; // Fecha y hora completa del evento en formato ISO
  soyColaborador: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class MisEventosService {
  private readonly baseApiUrl = `${environment.apiUrl}/api/eventos`;

  constructor(
    private http: HttpClient,
    private eventoService: EventoService,
    private archivoEventoService: ArchivoEventoService,
    private authService: AuthService,
    private colaboradoresService: ColaboradoresService
  ) {}

  // Get all events for the current user - This combines actual API calls
  getEventosPorUsuario(): Observable<Evento[]> {
    return this.authService.currentUser$.pipe(
      switchMap(user => {
        if (!user) {
          return of([]);
        }
        
        // Utilizamos forkJoin para obtener tanto los borradores, los eventos creados y colaboraciones en paralelo
        return forkJoin({
          // Obtener borradores - estos son los eventos en estado de borrador
          borradores: this.eventoService.getBorradoresPorUsuario(user.id).pipe(
            catchError(error => {
              console.error('Error al cargar borradores:', error);
              return of([]);
            })
          ),
          // Obtener todos los eventos publicados por el usuario actual usando el nuevo endpoint
          eventosPublicados: this.eventoService.getEventosPublicadosPorUsuario(user.id).pipe(
            catchError(error => {
              console.error('Error al cargar eventos publicados del usuario:', error);
              return of([]);
            })
          ),
          colaboraciones: this.http.get<any[]>(`${this.baseApiUrl}/colaborador/${user.id}`).pipe(
            catchError(error => {
              console.error('Error al cargar colaboraciones del usuario:', error);
              return of([]);
            })
          )
        }).pipe(
          switchMap(({ borradores, eventosPublicados, colaboraciones }) => {
            console.log('Borradores cargados:', borradores.length);
            console.log('Eventos publicados cargados:', eventosPublicados.length);
            
            // Process borradores
            const borradorObservables = borradores.map(borrador => 
              this.archivoEventoService.getImagenesEvento(borrador.id).pipe(
                switchMap(imagenes => {
                  const eventWithImage = {
                    ...borrador,
                    images: imagenes
                  };
                  
                  // If there are collaborator IDs, load their information
                  if (borrador.colaboradoresIds && borrador.colaboradoresIds.length > 0) {
                    return this.colaboradoresService.obtenerUsuariosPorIds(borrador.colaboradoresIds).pipe(
                      map(colaboradores => {
                        return {
                          ...eventWithImage,
                          // Mantener compatibilidad con el anterior nombre de colaborador
                          colaboradorNombre: colaboradores.length > 0 ? 
                            (colaboradores[0].nombreUsuario || colaboradores[0].username) : '',
                          // Guardamos todos los objetos Usuario de los colaboradores
                          colaboradoresUsuarios: colaboradores
                        };
                      }),
                      catchError(error => {
                        console.error(`Error al cargar colaboradores para borrador ${borrador.id}:`, error);
                        return of(eventWithImage);
                      })
                    );
                  } else {
                    return of(eventWithImage);
                  }
                }),
                switchMap(eventWithDetails => {
                  // Si el evento tiene un ID de usuario creador, buscar su nombre
                  if (eventWithDetails.idUsuario) {
                    return this.colaboradoresService.obtenerUsuarioPorId(eventWithDetails.idUsuario).pipe(
                      map(usuario => {
                        return {
                          ...eventWithDetails,
                          creadorNombre: usuario.nombreUsuario || usuario.username
                        };
                      }),
                      catchError(error => {
                        console.error(`Error al cargar creador para borrador ${borrador.id}:`, error);
                        return of(eventWithDetails);
                      }),
                      map(eventoConCreador => this.mapEventoToEventoModel(eventoConCreador, 'borrador'))
                    );
                  } else {
                    return of(this.mapEventoToEventoModel(eventWithDetails, 'borrador'));
                  }
                }),
                catchError(error => {
                  console.error(`Error al cargar imágenes para borrador ${borrador.id}:`, error);
                  return of(this.mapEventoToEventoModel(borrador, 'borrador'));
                })
              )
            );
            
            // Process created events
            const eventoObservables = eventosPublicados.map((evento: any) => 
              this.archivoEventoService.getImagenesEvento(evento.id).pipe(
                switchMap(imagenes => {
                  const eventWithImage = {
                    ...evento,
                    images: imagenes
                  };
                  
                  // Si tiene colaboradores, cargar los datos de TODOS los colaboradores
                  if (evento.colaboradoresIds && evento.colaboradoresIds.length > 0) {
                    return this.colaboradoresService.obtenerUsuariosPorIds(evento.colaboradoresIds).pipe(
                      map(colaboradores => {
                        return {
                          ...eventWithImage,
                          // Guardamos el nombre del primer colaborador para mantener compatibilidad
                          colaboradorNombre: colaboradores.length > 0 ? 
                            (colaboradores[0].nombreUsuario || colaboradores[0].username) : '',
                          // Guardamos el array completo de objetos Usuario de los colaboradores
                          colaboradoresUsuarios: colaboradores
                        };
                      }),
                      catchError(error => {
                        console.error(`Error al cargar colaboradores para evento ${evento.id}:`, error);
                        return of(eventWithImage);
                      })
                    );
                  } else {
                    return of(eventWithImage);
                  }
                }),
                switchMap(eventWithDetails => {
                  // Si el evento tiene un ID de usuario creador, buscar su nombre
                  if (eventWithDetails.idUsuario) {
                    return this.colaboradoresService.obtenerUsuarioPorId(eventWithDetails.idUsuario).pipe(
                      map(usuario => {
                        return {
                          ...eventWithDetails,
                          creadorNombre: usuario.nombreUsuario || usuario.username
                        };
                      }),
                      catchError(error => {
                        console.error(`Error al cargar creador para evento ${eventWithDetails.id}:`, error);
                        return of(eventWithDetails);
                      }),
                      map(eventoConCreador => {
                        // Los eventos que vienen del endpoint /usuario/{idUsuario} son todos publicados
                        // Pero aseguremos que se mapeen correctamente
                        // Si no tiene un campo estado, lo marcamos como publicado (los eventos del nuevo endpoint)
                        const status = !eventoConCreador.estado ? 'publicado' :
                                    eventoConCreador.estado === 'BORRADOR' ? 'borrador' :
                                    eventoConCreador.estado === 'CREADO' ? 'creado' :
                                    eventoConCreador.estado === 'PUBLICADO' ? 'publicado' :
                                    eventoConCreador.estado === 'FINALIZADO' ? 'finalizado' : 'publicado';
                        
                        console.log(`Evento ${eventoConCreador.id} mapeado con status: ${status}`);
                        return this.mapEventoToEventoModel(eventoConCreador, status);
                      })
                    );
                  } else {
                    // Si no hay ID de usuario, seguir con el mapeo normal
                    const status = !eventWithDetails.estado ? 'publicado' :
                                  eventWithDetails.estado === 'BORRADOR' ? 'borrador' :
                                  eventWithDetails.estado === 'CREADO' ? 'creado' :
                                  eventWithDetails.estado === 'PUBLICADO' ? 'publicado' :
                                  eventWithDetails.estado === 'FINALIZADO' ? 'finalizado' : 'publicado';
                    
                    console.log(`Evento ${eventWithDetails.id} mapeado con status: ${status}`);
                    return of(this.mapEventoToEventoModel(eventWithDetails, status));
                  }
                }),
                catchError(error => {
                  console.error(`Error al cargar imágenes para evento ${evento.id}:`, error);
                  
                  // Los eventos que vienen del endpoint /usuario/{idUsuario} son todos publicados
                  // Pero aseguremos que se mapeen correctamente
                  // Si no tiene un campo estado, lo marcamos como publicado (los eventos del nuevo endpoint)
                  const status = !evento.estado ? 'publicado' :
                                evento.estado === 'BORRADOR' ? 'borrador' :
                                evento.estado === 'CREADO' ? 'creado' :
                                evento.estado === 'PUBLICADO' ? 'publicado' :
                                evento.estado === 'FINALIZADO' ? 'finalizado' : 'publicado';
                  
                  console.log(`Evento ${evento.id} (error imagen) mapeado con status: ${status}`);
                  return of(this.mapEventoToEventoModel(evento, status));
                })
              )
            );
            
            // Procesar colaboraciones (publicados), enriquecer con creador y colaboradores y marcar bandera
            const colaboracionObservables = (colaboraciones || []).map((evento: any) =>
              this.archivoEventoService.getImagenesEvento(evento.id).pipe(
                switchMap(imagenes => {
                  const eventWithImage = { ...evento, images: imagenes };
                  // Cargar lista de colaboradores aceptados (nombres)
                  const loadColabs$ = (eventWithImage.colaboradoresIds && eventWithImage.colaboradoresIds.length > 0)
                    ? this.colaboradoresService.obtenerUsuariosPorIds(eventWithImage.colaboradoresIds).pipe(
                        map(colaboradores => ({ ...eventWithImage, colaboradoresUsuarios: colaboradores })),
                        catchError(() => of(eventWithImage))
                      )
                    : of(eventWithImage);
                  return loadColabs$;
                }),
                switchMap(eventWithDetails => {
                  // Cargar nombre del creador
                  if (eventWithDetails.idUsuario) {
                    return this.colaboradoresService.obtenerUsuarioPorId(eventWithDetails.idUsuario).pipe(
                      map(usuario => ({ ...eventWithDetails, creadorNombre: (usuario?.nombreUsuario || usuario?.username) })),
                      catchError(() => of(eventWithDetails))
                    );
                  }
                  return of(eventWithDetails);
                }),
                map(enriched => this.mapEventoToEventoModel(enriched, 'publicado')),
                map(mapped => ({ ...mapped, soyColaborador: true }))
              )
            );

            // Combine all observables into one that emits when all are complete
            const allObservables = [...borradorObservables, ...eventoObservables, ...colaboracionObservables];
            
            if (allObservables.length === 0) {
              return of([]);
            }
            
            return forkJoin(allObservables);
          }),
          catchError(error => {
            console.error('Error al cargar eventos:', error);
            return of([]);
          })
        );
      })
    );
  }

  // Filter events by status
  getEventosPorStatus(status: string): Observable<Evento[]> {
    return this.getEventosPorUsuario().pipe(
      map(eventos => {
        if (status === 'todos') {
          return eventos;
        } else {
          return eventos.filter(evento => evento.status === this.mapStatusParaFiltro(status));
        }
      })
    );
  }
  
  // Map filter status to status value
  private mapStatusParaFiltro(status: string): 'creado' | 'borrador' | 'publicado' {
    switch (status) {
      case 'creados': return 'publicado';  // Cambiado de 'creado' a 'publicado' para mostrar eventos publicados
      case 'borradores': return 'borrador';
      default: return 'publicado';  // Cambiado de 'creado' a 'publicado'
    }
  }

  // Map a single evento from the API to our Evento model
  private mapEventoToEventoModel(evento: any, defaultStatus: 'creado' | 'borrador' | 'publicado' | 'finalizado' = 'creado'): Evento {
    // Extract date and time from fechaHoraEvento if present
    let date = '';
    let time = '';
    
    if (evento.fechaHoraEvento) {
      const fechaHora = new Date(evento.fechaHoraEvento);
      const month = fechaHora.toLocaleString('es-ES', { month: 'short' }).toUpperCase();
      const day = fechaHora.getDate();
      date = `${day} ${month}`;
      
      // Format time
      const hours = fechaHora.getHours().toString().padStart(2, '0');
      const minutes = fechaHora.getMinutes().toString().padStart(2, '0');
      time = `${hours}:${minutes} hs`;
    }
    
    // Get the first image URL if available, otherwise use placeholder
    let imageUrl = 'assets/logo/images/event-placeholder.jpg';
    if (evento.images && evento.images.length > 0) {
      // Use the first image in the list
      imageUrl = evento.images[0].url;
      console.log('Using image URL for evento:', evento.id, imageUrl);
    }
    
    // Extract collaborator name if available
    let collaboratorName = '';
    let collaborators: any[] = [];
    
    // First try to use the collaboratorNombre from the enhanced event object
    if (evento.colaboradorNombre) {
      collaboratorName = evento.colaboradorNombre;
    } 
    // Otherwise check for other properties that might contain collaborator info
    else if (evento.colaboradores && evento.colaboradores.length > 0) {
      // Use first collaborator name if available
      collaboratorName = evento.colaboradores[0].nombreUsuario || evento.colaboradores[0].username || '';
    } else if (evento.colaboradoresNombres && evento.colaboradoresNombres.length > 0) {
      // If we have pre-loaded collaborator names, use the first one
      collaboratorName = evento.colaboradoresNombres[0] || '';
    }
    
    // Preparar el arreglo de colaboradores para la nueva funcionalidad
    if (evento.colaboradoresUsuarios && evento.colaboradoresUsuarios.length > 0) {
      // Si ya tenemos los objetos Usuario completos, usarlos directamente
      collaborators = evento.colaboradoresUsuarios;
    } else if (evento.colaboradoresIds && evento.colaboradoresIds.length > 0) {
      // Crear objetos básicos para los colaboradores a partir de los IDs
      collaborators = evento.colaboradoresIds.map((id: string, index: number) => {
        let username = '';
        
        // Si tenemos nombres de colaboradores disponibles, usarlos
        if (evento.colaboradoresNombres && evento.colaboradoresNombres[index]) {
          username = evento.colaboradoresNombres[index];
        } else if (index === 0 && evento.colaboradorNombre) {
          username = evento.colaboradorNombre;
        } else {
          username = `Colaborador ${index + 1}`;
        }
        
        return {
          id: id,
          username: username
        };
      });
    }
    
    return {
      id: evento.id,
      title: evento.titulo || 'Evento sin título',
      date: date,
      time: time,
      location: evento.ubicacion || 'Sin ubicación',
      image: imageUrl,
      creator: evento.creadorNombre || evento.creador?.nombreCompleto || evento.creador?.username || 'Usuario', // Usar el nombre real del creador obtenido
      collaborator: collaboratorName, // Mantener por compatibilidad
      collaborators: collaborators, // Nueva propiedad con array de colaboradores
      interested: evento.cantidadInteresados || 0, // Usar la información de interesados si está disponible
      description: evento.descripcion || 'Sin descripción',
      status: defaultStatus,
      fechaHoraEvento: evento.fechaHoraEvento || '', // Preservar la fecha/hora original completa
      soyColaborador: !!evento.soyColaborador
    };
  }
}
