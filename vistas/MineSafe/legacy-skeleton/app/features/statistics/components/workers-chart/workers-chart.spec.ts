import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WorkersChart } from './workers-chart';

describe('WorkersChart', () => {
  let component: WorkersChart;
  let fixture: ComponentFixture<WorkersChart>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [WorkersChart],
    }).compileComponents();

    fixture = TestBed.createComponent(WorkersChart);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
