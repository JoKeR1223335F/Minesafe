import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EmergencyHistory } from './emergency-history';

describe('EmergencyHistory', () => {
  let component: EmergencyHistory;
  let fixture: ComponentFixture<EmergencyHistory>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EmergencyHistory],
    }).compileComponents();

    fixture = TestBed.createComponent(EmergencyHistory);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
