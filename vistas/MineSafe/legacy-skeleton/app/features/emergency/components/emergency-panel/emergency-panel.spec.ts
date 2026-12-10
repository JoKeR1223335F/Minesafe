import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EmergencyPanel } from './emergency-panel';

describe('EmergencyPanel', () => {
  let component: EmergencyPanel;
  let fixture: ComponentFixture<EmergencyPanel>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EmergencyPanel],
    }).compileComponents();

    fixture = TestBed.createComponent(EmergencyPanel);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
