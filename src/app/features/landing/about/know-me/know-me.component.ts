import { ChangeDetectionStrategy, Component } from '@angular/core';

import { publicProfile } from '../../public-profile';
import { ProfileStructuredDataDirective } from './profile-structured-data.directive';

@Component({
  selector: 'app-know-me',
  changeDetection: ChangeDetectionStrategy.OnPush,
  hostDirectives: [ProfileStructuredDataDirective],
  templateUrl: './know-me.component.html',
  styleUrl: './know-me.component.css'
})
export class KnowMeComponent {
  protected readonly profile = publicProfile;
}
