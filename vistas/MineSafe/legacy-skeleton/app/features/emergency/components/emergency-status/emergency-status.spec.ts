import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EmergencyStatus } from './emergency-status';

describe('EmergencyStatus', () => {
  let component: EmergencyStatus;
  let fixture: ComponentFixture<EmergencyStatus>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EmergencyStatus],
    }).compileComponents();

    fixture = TestBed.createComponent(EmergencyStatus);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
