import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SimulationLog } from './simulation-log';

describe('SimulationLog', () => {
  let component: SimulationLog;
  let fixture: ComponentFixture<SimulationLog>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SimulationLog],
    }).compileComponents();

    fixture = TestBed.createComponent(SimulationLog);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
