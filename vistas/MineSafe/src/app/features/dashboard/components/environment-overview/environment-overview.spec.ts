import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EnvironmentOverview } from './environment-overview';

describe('EnvironmentOverview', () => {
  let component: EnvironmentOverview;
  let fixture: ComponentFixture<EnvironmentOverview>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EnvironmentOverview],
    }).compileComponents();

    fixture = TestBed.createComponent(EnvironmentOverview);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
