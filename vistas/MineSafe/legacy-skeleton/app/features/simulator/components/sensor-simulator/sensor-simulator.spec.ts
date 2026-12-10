import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SensorSimulator } from './sensor-simulator';

describe('SensorSimulator', () => {
  let component: SensorSimulator;
  let fixture: ComponentFixture<SensorSimulator>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SensorSimulator],
    }).compileComponents();

    fixture = TestBed.createComponent(SensorSimulator);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
