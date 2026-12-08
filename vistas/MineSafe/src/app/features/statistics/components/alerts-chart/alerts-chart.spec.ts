import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AlertsChart } from './alerts-chart';

describe('AlertsChart', () => {
  let component: AlertsChart;
  let fixture: ComponentFixture<AlertsChart>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AlertsChart],
    }).compileComponents();

    fixture = TestBed.createComponent(AlertsChart);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
