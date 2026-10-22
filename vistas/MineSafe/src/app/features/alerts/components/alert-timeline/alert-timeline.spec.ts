import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AlertTimeline } from './alert-timeline';

describe('AlertTimeline', () => {
  let component: AlertTimeline;
  let fixture: ComponentFixture<AlertTimeline>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AlertTimeline],
    }).compileComponents();

    fixture = TestBed.createComponent(AlertTimeline);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
