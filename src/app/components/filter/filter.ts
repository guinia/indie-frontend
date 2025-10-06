import { Component, EventEmitter, Output } from '@angular/core';

@Component({
  selector: 'app-filter',
  imports: [],
  templateUrl: './filter.html',
  styleUrl: './filter.scss'
})
export class Filter {
  @Output() filterChange = new EventEmitter<string>();

  onFilterSelect(filterType: string) {
    this.filterChange.emit(filterType);
    console.log('Filtro seleccionado:', filterType);
  }
}
