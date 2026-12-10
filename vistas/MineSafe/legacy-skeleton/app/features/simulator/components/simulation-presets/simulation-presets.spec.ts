import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SimulationPresets } from './simulation-presets';

describe('SimulationPresets', () => {
  let component: SimulationPresets;
  let fixture: ComponentFixture<SimulationPresets>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SimulationPresets],
    }).compileComponents();

    fixture = TestBed.createComponent(SimulationPresets);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
