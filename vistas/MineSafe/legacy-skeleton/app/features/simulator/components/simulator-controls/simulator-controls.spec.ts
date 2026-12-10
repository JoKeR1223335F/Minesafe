import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SimulatorControls } from './simulator-controls';

describe('SimulatorControls', () => {
  let component: SimulatorControls;
  let fixture: ComponentFixture<SimulatorControls>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SimulatorControls],
    }).compileComponents();

    fixture = TestBed.createComponent(SimulatorControls);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
