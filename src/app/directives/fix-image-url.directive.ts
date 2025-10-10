import { Directive, ElementRef, Input, OnChanges, SimpleChanges } from '@angular/core';

@Directive({
  selector: 'img[appFixImageUrl]',
  standalone: true
})
export class FixImageUrlDirective implements OnChanges {
  @Input() appFixImageUrl: string | undefined;

  constructor(private el: ElementRef) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['appFixImageUrl'] && this.appFixImageUrl) {
      // Corrige la URL de la imagen
      let url = this.appFixImageUrl;
      
      // Corregir dobles slashes en la ruta (excepto después del protocolo)
      if (url && url.includes('//')) {
        url = url.replace(/(https?:\/\/)|(\/\/+)/g, function(match, protocol) {
          return protocol || '/';
        });
        console.log('URL original en directiva:', this.appFixImageUrl);
        console.log('URL corregida en directiva:', url);
      }
      
      // Aplicar la URL corregida al elemento
      this.el.nativeElement.src = url;
    }
  }
}