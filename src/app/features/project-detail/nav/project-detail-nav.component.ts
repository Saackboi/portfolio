import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

@Component({
  selector: 'app-project-detail-nav',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './project-detail-nav.component.html',
  styleUrl: './project-detail-nav.component.css'
})
export class ProjectDetailNavComponent {
  @Input() code = '';
}
