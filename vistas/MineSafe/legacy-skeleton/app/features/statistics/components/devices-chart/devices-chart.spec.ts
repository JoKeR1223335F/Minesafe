import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DevicesChart } from './devices-chart';

describe('DevicesChart', () => {
  let component: DevicesChart;
  let fixture: ComponentFixture<DevicesChart>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DevicesChart],
    }).compileComponents();

    fixture = TestBed.createComponent(DevicesChart);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
