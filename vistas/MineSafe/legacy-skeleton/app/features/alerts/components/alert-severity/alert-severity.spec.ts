import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AlertSeverity } from './alert-severity';

describe('AlertSeverity', () => {
  let component: AlertSeverity;
  let fixture: ComponentFixture<AlertSeverity>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AlertSeverity],
    }).compileComponents();

    fixture = TestBed.createComponent(AlertSeverity);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
