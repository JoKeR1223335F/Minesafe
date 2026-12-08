import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SimulatorStatus } from './simulator-status';

describe('SimulatorStatus', () => {
  let component: SimulatorStatus;
  let fixture: ComponentFixture<SimulatorStatus>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SimulatorStatus],
    }).compileComponents();

    fixture = TestBed.createComponent(SimulatorStatus);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
