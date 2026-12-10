import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DeviceFilters } from './device-filters';

describe('DeviceFilters', () => {
  let component: DeviceFilters;
  let fixture: ComponentFixture<DeviceFilters>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DeviceFilters],
    }).compileComponents();

    fixture = TestBed.createComponent(DeviceFilters);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
