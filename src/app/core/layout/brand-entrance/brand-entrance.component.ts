import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'app-brand-entrance',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './brand-entrance.component.html',
  styleUrl: './brand-entrance.component.css'
})
export class BrandEntranceComponent {}
