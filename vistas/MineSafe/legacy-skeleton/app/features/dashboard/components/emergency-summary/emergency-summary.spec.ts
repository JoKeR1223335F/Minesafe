import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EmergencySummary } from './emergency-summary';

describe('EmergencySummary', () => {
  let component: EmergencySummary;
  let fixture: ComponentFixture<EmergencySummary>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EmergencySummary],
    }).compileComponents();

    fixture = TestBed.createComponent(EmergencySummary);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
